import { describe, expect, it } from 'vitest'
import type { DoseRow, ProtocolRow } from '@/data/database.types'
import { doseGaps, rowsForGap } from './gap'

const protocol = (over: Partial<ProtocolRow> = {}): ProtocolRow => ({
  id: 'ss',
  patient_id: 'u',
  created_by: 'u',
  compound_id: 'ss-31',
  name: 'SS-31',
  route: 'sc',
  unit: 'mg',
  start_date: '2026-11-09',
  time_of_day: '09:00',
  times: ['09:00'],
  // Monday, Wednesday and Friday.
  steps: [{ doseMg: 4.25, intervalDays: 1, weekdays: [1, 3, 5], durationWeeks: 12 }],
  components: [],
  status: 'active',
  template_id: null,
  notes: null,
  created_at: '',
  updated_at: '',
  ...over,
})
const dose = (iso: string, over: Partial<DoseRow> = {}): DoseRow => ({
  id: iso,
  patient_id: 'u',
  protocol_id: 'ss',
  compound_id: 'ss-31',
  dose_mg: 4.25,
  administered_at: new Date(iso).toISOString(),
  site_id: null,
  inventory_id: null,
  batch_id: null,
  planned_at: null,
  notes: null,
  created_at: '',
  ...over,
})
const NONE = new Set<string>()
const kept = [dose('2026-11-11T09:05'), dose('2026-11-13T09:00'), dose('2026-11-16T09:10')]
// Sunday, two weeks after the last dose: Wed 18, Fri 20, Mon 23, Wed 25, Fri 27 went by.
const NOW = new Date('2026-11-29T12:00')

describe('doseGaps', () => {
  it('finds the administrations nobody wrote down since the last dose', () => {
    const [gap] = doseGaps([protocol()], kept, NOW, NONE)
    expect(gap).toMatchObject({ days: 13, last: new Date('2026-11-16T09:10') })
    expect(gap!.missed.map((m) => m.at.getDate())).toEqual([18, 20, 23, 25, 27])
  })

  it('stays quiet while the log keeps up, after one or two misses and for a plan on hold', () => {
    expect(doseGaps([protocol()], kept, new Date('2026-11-17T12:00'), NONE)).toEqual([])
    expect(doseGaps([protocol()], kept, new Date('2026-11-20T20:00'), NONE)).toEqual([])
    expect(doseGaps([protocol({ status: 'paused' })], kept, NOW, NONE)).toEqual([])
  })

  it('asks once per gap: answered it is gone, until doses come back and stop again', () => {
    const [gap] = doseGaps([protocol()], kept, NOW, NONE)
    const answered = new Set([gap!.key])
    expect(doseGaps([protocol()], kept, NOW, answered)).toEqual([])
    const back = [...kept, dose('2026-11-30T09:00')]
    expect(doseGaps([protocol()], back, new Date('2026-12-12T12:00'), answered)).toHaveLength(1)
  })

  it('counts from the start of a plan that was never logged', () => {
    const [gap] = doseGaps([protocol()], [], NOW, NONE)
    expect(gap).toMatchObject({ last: null, days: 20 })
    expect(gap!.missed).toHaveLength(9)
  })
})

describe('rowsForGap', () => {
  it('writes each one at its planned time, a batch per syringe, without vial or site', () => {
    const blend = protocol({ components: [{ compoundId: 'mots-c', doseMg: 1 }] })
    const [gap] = doseGaps([blend], kept, NOW, NONE)
    let n = 0
    const rows = rowsForGap(gap!, 'u', () => `b${++n}`)
    expect(rows).toHaveLength(10)
    expect(rows.slice(0, 3).map((r) => [r.compound_id, r.dose_mg, r.batch_id])).toEqual([
      ['ss-31', 4.25, 'b1'],
      ['mots-c', 1, 'b1'],
      ['ss-31', 4.25, 'b2'],
    ])
    expect(rows[0]!.administered_at).toBe(new Date('2026-11-18T09:00').toISOString())
    expect(rows[0]!.planned_at).toBe(rows[0]!.administered_at)
    expect(rows.some((r) => r.inventory_id || r.site_id)).toBe(false)
  })
})
