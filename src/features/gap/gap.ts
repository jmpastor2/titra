/**
 * When the log and the plan have parted: a protocol still active with several administrations
 * in a row that nobody wrote down. The app cannot know why (stopped, on holiday, taken and not
 * logged), so it asks once instead of counting misses for weeks. Pure, unit-tested.
 */
import { differenceInCalendarDays, parseISO, startOfDay } from 'date-fns'
import type { Database, DoseRow, ProtocolRow } from '@/data/database.types'
import { toDoseEvent, toProtocolLike } from '@/data/mappers'
import {
  componentsAt,
  currentStep,
  matchDoses,
  matchToleranceH,
  normaliseTimes,
  scheduledDoses,
  type PlannedDose,
} from '@/domain/dosing/schedule'
import { protocolDoseRows } from '@/features/doses/week'
import { byText } from '@/lib/compare'

/** Both have to be reached: a weekly dose missed once, or three in one day, is not a gap. */
export const GAP_DAYS = 6
export const GAP_DOSES = 3

const HOUR_MS = 3_600_000

type DoseInsert = Database['public']['Tables']['doses']['Insert']

export interface DoseGap {
  protocol: ProtocolRow
  /** The last dose logged, or null when none ever was. */
  last: Date | null
  /** Whole days since it, or since the plan began. */
  days: number
  /** The administrations planned since then that nothing covers, oldest first. */
  missed: PlannedDose[]
  /** Under this key "asked and answered" is remembered (alert_dismissals): one per gap. */
  key: string
}

/** The gaps to ask about now, the longest first; `answered` holds the keys already dealt with. */
export function doseGaps(
  protocols: readonly ProtocolRow[],
  doses: readonly DoseRow[],
  now: Date,
  answered: ReadonlySet<string>,
): DoseGap[] {
  return protocols
    .filter((p) => p.status === 'active')
    .flatMap((protocol): DoseGap[] => {
      const pl = toProtocolLike(protocol)
      const events = protocolDoseRows(protocol, doses)
        .map(toDoseEvent)
        .filter((e) => e.at <= now)
        .toSorted((a, b) => a.at.getTime() - b.at.getTime())
      const last = events.at(-1)?.at ?? null
      const from = last ?? startOfDay(parseISO(protocol.start_date))
      const days = differenceInCalendarDays(now, from)
      const key = `gap:${protocol.id}:${last ? last.toISOString() : 'start'}`
      if (days < GAP_DAYS || answered.has(key)) return []
      const tolH = matchToleranceH(currentStep(pl, now)?.step, normaliseTimes(pl.times))
      const due = new Date(now.getTime() - tolH * HOUR_MS)
      const missed = matchDoses(scheduledDoses(pl, startOfDay(from), due), events, tolH)
        .slots.filter((s) => !s.takenAt && s.at > from)
        .map(({ at, doseMg, stepIndex }) => ({ at, doseMg, stepIndex }))
      return missed.length < GAP_DOSES ? [] : [{ protocol, last, days, missed, key }]
    })
    .toSorted((a, b) => b.days - a.days || byText(a.protocol.id, b.protocol.id))
}

/**
 * The missed administrations as taken at their planned time: one batch each, every compound of
 * the syringe in it. No site and no vial: nobody remembers them weeks later, and guessing the
 * vial would take from the stock what may not have come out of it.
 */
export function rowsForGap(
  gap: DoseGap,
  patientId: string,
  newId: () => string = () => crypto.randomUUID(),
): DoseInsert[] {
  const pl = toProtocolLike(gap.protocol)
  return gap.missed.flatMap(({ at, doseMg }) => {
    const batch = newId()
    const when = at.toISOString()
    return [{ compoundId: pl.compoundId, doseMg }, ...componentsAt(pl, doseMg)].map((d) => ({
      patient_id: patientId,
      protocol_id: gap.protocol.id,
      compound_id: d.compoundId,
      dose_mg: d.doseMg,
      administered_at: when,
      planned_at: when,
      batch_id: batch,
    }))
  })
}
