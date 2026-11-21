/**
 * Supplement takes of a day: what is planned (its times, on its weekdays), what was marked,
 * and what that leaves. Pure; see schedule.test.ts. A take is matched to its log by the
 * planned instant, so marking it at 10:30 still covers the 09:00 one.
 */
import { addDays, getISODay, startOfDay } from 'date-fns'
import type { SupplementLogRow, SupplementRow } from '@/data/database.types'
import { atTimeOfDay } from '@/domain/dosing/schedule'

export type TakeStatus = 'taken' | 'due' | 'upcoming' | 'missed'

export interface SupplementTake {
  key: string
  supplement: SupplementRow
  /** The planned instant; for a take outside the schedule, when it was marked. */
  at: Date
  log: SupplementLogRow | null
  status: TakeStatus
  /** Marked although nothing was planned for it. */
  extra?: boolean
}

/** Whether a supplement is planned on that day (no weekdays = every day). */
export function plannedOn(s: Pick<SupplementRow, 'weekdays' | 'active'>, day: Date): boolean {
  return s.active && (s.weekdays.length === 0 || s.weekdays.includes(getISODay(day)))
}

/**
 * The takes of `day`, judged against `now`: a planned take is due once its time has come and
 * missed once the day is over without a mark. Sorted by time.
 */
export function supplementTakes(
  supplements: readonly SupplementRow[],
  logs: readonly SupplementLogRow[],
  day: Date,
  now: Date,
): SupplementTake[] {
  const dayStart = startOfDay(day)
  const dayEnd = addDays(dayStart, 1)
  const past = dayEnd <= now
  const out: SupplementTake[] = []
  const used = new Set<string>()

  for (const s of supplements) {
    const mine = logs.filter((l) => l.supplement_id === s.id)
    if (plannedOn(s, day)) {
      for (const time of s.times) {
        const at = atTimeOfDay(dayStart, time)
        const log = mine.find(
          (l) => l.planned_at && new Date(l.planned_at).getTime() === at.getTime(),
        )
        if (log) used.add(log.id)
        out.push({
          key: `${s.id}:${at.getTime()}`,
          supplement: s,
          at,
          log: log ?? null,
          status: log ? 'taken' : past ? 'missed' : at <= now ? 'due' : 'upcoming',
        })
      }
    }
    // Marks of this day that cover no planned take: an extra, or a time since changed.
    for (const l of mine) {
      const taken = new Date(l.taken_at)
      if (used.has(l.id) || taken < dayStart || taken >= dayEnd) continue
      out.push({
        key: `${s.id}:log:${l.id}`,
        supplement: s,
        at: taken,
        log: l,
        status: 'taken',
        extra: true,
      })
    }
  }
  return out.toSorted(
    (a, b) => a.at.getTime() - b.at.getTime() || a.supplement.name.localeCompare(b.supplement.name),
  )
}
