import { describe, expect, it } from 'vitest'
import type { SupplementRow } from '@/data/database.types'
import { labAccount } from '@/features/exposure/testData'
import { byPart, dayEntries, partOf, summarize } from './dayEntries'

const magnesio: SupplementRow = {
  id: 'mg',
  patient_id: 'p',
  name: 'Magnesio',
  kind: 'mineral',
  amount: 300,
  unit: 'mg',
  times: ['22:00'],
  weekdays: [],
  active: true,
  notes: null,
  created_at: '',
  updated_at: '',
}

describe('dayEntries', () => {
  it('lists the protocols and the supplements of the day together, in time order', () => {
    const now = new Date(2026, 9, 5, 12)
    const lab = labAccount(now)
    const entries = dayEntries({
      protocols: lab.protocols,
      doses: lab.doses,
      supplements: [magnesio],
      logs: [],
      day: now,
      now,
    })
    expect(entries.some((e) => e.kind === 'dose')).toBe(true)
    expect(entries.find((e) => e.kind === 'supplement')).toMatchObject({ status: 'upcoming' })
    const times = entries.map((e) => e.at.getTime())
    expect(times).toEqual(times.toSorted((a, b) => a - b))
    const s = summarize(entries)
    expect(s.taken + s.left + s.missed).toBe(s.total)
  })

  it('shows tomorrow as a plan: nothing taken, everything upcoming', () => {
    const now = new Date(2026, 9, 5, 12)
    const lab = labAccount(now)
    const tomorrow = new Date(2026, 9, 6)
    const entries = dayEntries({
      protocols: lab.protocols,
      doses: lab.doses,
      supplements: [magnesio],
      logs: [],
      day: tomorrow,
      now,
    })
    expect(entries.length).toBeGreaterThan(0)
    expect(entries.every((e) => e.status === 'upcoming')).toBe(true)
  })
})

describe('partOf', () => {
  const day = new Date(2026, 10, 21)
  it('reads the small hours, the parts of the day and tonight after midnight', () => {
    expect(partOf(new Date(2026, 10, 21, 1), day)).toBe('smallHours')
    expect(partOf(new Date(2026, 10, 21, 9), day)).toBe('morning')
    expect(partOf(new Date(2026, 10, 21, 16), day)).toBe('afternoon')
    expect(partOf(new Date(2026, 10, 21, 22), day)).toBe('evening')
    expect(partOf(new Date(2026, 10, 22, 1), day)).toBe('night')
    expect(byPart([], day)).toEqual([])
  })
})

describe('dayEntries across midnight', () => {
  it('keeps a shot planned after midnight on its own evening, not on the next day too', () => {
    const now = new Date(2026, 9, 5, 12)
    const lab = labAccount(now)
    const keys = (day: Date) =>
      dayEntries({
        protocols: lab.protocols,
        doses: lab.doses,
        supplements: [],
        logs: [],
        day,
        now,
      }).map((e) => e.key)
    const monday = keys(new Date(2026, 9, 5))
    const tuesday = keys(new Date(2026, 9, 6))
    expect(monday.filter((k) => tuesday.includes(k))).toEqual([])
  })
})
