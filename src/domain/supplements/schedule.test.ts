import { describe, expect, it } from 'vitest'
import type { SupplementLogRow, SupplementRow } from '@/data/database.types'
import { plannedOn, supplementTakes } from './schedule'

const sup = (over: Partial<SupplementRow> = {}): SupplementRow => ({
  id: 's1',
  patient_id: 'p',
  name: 'Magnesio',
  kind: 'mineral',
  amount: 300,
  unit: 'mg',
  times: ['09:00', '21:00'],
  weekdays: [],
  active: true,
  notes: null,
  created_at: '',
  updated_at: '',
  ...over,
})
const log = (planned: Date | null, taken: Date, id = 'l1'): SupplementLogRow => ({
  id,
  patient_id: 'p',
  supplement_id: 's1',
  planned_at: planned?.toISOString() ?? null,
  taken_at: taken.toISOString(),
  created_at: '',
})
// Saturday 21 Nov 2026.
const day = new Date(2026, 10, 21)
const at = (h: number, m = 0) => new Date(2026, 10, 21, h, m)

describe('plannedOn', () => {
  it('is every day without weekdays, only those days with them, never when paused', () => {
    expect(plannedOn(sup(), day)).toBe(true)
    expect(plannedOn(sup({ weekdays: [1, 3, 5] }), day)).toBe(false)
    expect(plannedOn(sup({ weekdays: [6] }), day)).toBe(true)
    expect(plannedOn(sup({ active: false }), day)).toBe(false)
  })
})

describe('supplementTakes', () => {
  it('matches a late mark to its planned take and judges the rest against now', () => {
    const takes = supplementTakes([sup()], [log(at(9), at(10, 30))], day, at(12))
    expect(takes.map((t) => t.status)).toEqual(['taken', 'upcoming'])
    expect(takes[0]!.at).toEqual(at(9))
  })

  it('marks the open takes of a past day as missed and of a future day as upcoming', () => {
    expect(
      supplementTakes([sup()], [], day, new Date(2026, 10, 22, 8)).map((t) => t.status),
    ).toEqual(['missed', 'missed'])
    expect(supplementTakes([sup()], [], day, new Date(2026, 10, 20)).map((t) => t.status)).toEqual([
      'upcoming',
      'upcoming',
    ])
    expect(supplementTakes([sup()], [], day, at(9, 5))[0]!.status).toBe('due')
  })

  it('lists a mark outside the schedule as an extra', () => {
    const takes = supplementTakes([sup({ times: ['09:00'] })], [log(null, at(15))], day, at(16))
    expect(takes).toHaveLength(2)
    expect(takes[1]).toMatchObject({ status: 'taken', extra: true })
  })
})
