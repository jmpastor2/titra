/**
 * Mi día: every take of one day in one list — the administrations of the protocols and the
 * supplements — with what is done and what is left. Pure; see dayEntries.test.ts.
 */
import { addDays, startOfDay } from 'date-fns'
import type { DoseRow, ProtocolRow, SupplementLogRow, SupplementRow } from '@/data/database.types'
import type { AgendaStatus } from '@/domain/dosing/schedule'
import { supplementTakes, type SupplementTake } from '@/domain/supplements/schedule'
import { buildToday, NIGHT_UNTIL_H, type TodayItem } from '@/features/today/agenda'

export type EntryStatus = 'taken' | 'due' | 'upcoming' | 'missed'

export type DayEntry =
  | { kind: 'dose'; key: string; at: Date; status: EntryStatus; item: TodayItem }
  | { kind: 'supplement'; key: string; at: Date; status: EntryStatus; take: SupplementTake }

/** «Retrasada» is a due take that is late: for the day list both mean «toca». */
const fromAgenda = (s: AgendaStatus): EntryStatus => (s === 'overdue' ? 'due' : s)

export function dayEntries(input: {
  protocols: readonly ProtocolRow[]
  doses: readonly DoseRow[]
  supplements: readonly SupplementRow[]
  logs: readonly SupplementLogRow[]
  day: Date
  now: Date
}): DayEntry[] {
  const { protocols, doses, supplements, logs, day, now } = input
  const dayStart = startOfDay(day)
  // Last night's shot, planned after midnight, belongs to yesterday: Hoy shows it in the small
  // hours, but a day list keeps each take on one day only.
  const lastNight = new Set(
    buildToday(protocols, doses, now, addDays(dayStart, -1))
      .filter((item) => item.at >= dayStart)
      .map((item) => item.key),
  )
  const doseEntries: DayEntry[] = buildToday(protocols, doses, now, day)
    .filter((item) => !lastNight.has(item.key))
    // An overdue shot of an earlier day is shown on today only, not on every later day.
    .filter((item) => item.status !== 'overdue' || item.at >= dayStart || sameDay(day, now))
    .map((item) => ({
      kind: 'dose',
      key: item.key,
      at: item.at,
      status: fromAgenda(item.status),
      item,
    }))
  const supplementEntries: DayEntry[] = supplementTakes(supplements, logs, day, now).map(
    (take) => ({
      kind: 'supplement',
      key: take.key,
      at: take.at,
      status: take.status,
      take,
    }),
  )
  return [...doseEntries, ...supplementEntries].toSorted((a, b) => a.at.getTime() - b.at.getTime())
}

const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime()

export interface DaySummary {
  /** Takes planned for the day (extras included once taken). */
  total: number
  taken: number
  /** Still to do: due now or later today. */
  left: number
  missed: number
}

export function summarize(entries: readonly DayEntry[]): DaySummary {
  const count = (s: EntryStatus) => entries.filter((e) => e.status === s).length
  return {
    total: entries.length,
    taken: count('taken'),
    left: count('due') + count('upcoming'),
    missed: count('missed'),
  }
}

export type DayPart = 'smallHours' | 'morning' | 'afternoon' | 'evening' | 'night'

/**
 * Part of the day a take falls in. Before 06:00 it is the small hours (last night's shot,
 * planned after midnight); after this day's midnight it is tonight's.
 */
export function partOf(at: Date, day: Date): DayPart {
  if (at >= addDays(startOfDay(day), 1)) return 'night'
  const h = at.getHours()
  if (h < NIGHT_UNTIL_H) return 'smallHours'
  if (h < 14) return 'morning'
  if (h < 20) return 'afternoon'
  return 'evening'
}

/** The entries grouped by part of the day, in order, leaving out empty parts. */
export function byPart(
  entries: readonly DayEntry[],
  day: Date,
): { part: DayPart; entries: DayEntry[] }[] {
  const parts: DayPart[] = ['smallHours', 'morning', 'afternoon', 'evening', 'night']
  return parts
    .map((part) => ({ part, entries: entries.filter((e) => partOf(e.at, day) === part) }))
    .filter((g) => g.entries.length > 0)
}
