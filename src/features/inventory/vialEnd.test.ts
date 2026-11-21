import { describe, expect, it } from 'vitest'
import { finishPatch, vialYield } from './vialEnd'

const vial = { id: 'v1', compound_id: 'mots-c', total_mg: 10 }
const dose = (mg: number, over: Partial<{ inventory_id: string; compound_id: string }> = {}) => ({
  inventory_id: 'v1',
  compound_id: 'mots-c',
  dose_mg: mg,
  ...over,
})

describe('vialYield', () => {
  it('measures what the vial gave against its label', () => {
    const y = vialYield(vial, [dose(1.5), dose(1.5), dose(1.5), dose(1.5), dose(1.5)])
    expect(y.drawnMg).toBe(7.5)
    expect(y.doses).toBe(5)
    expect(y.shortMg).toBe(2.5)
    expect(y.typicalDoseMg).toBe(1.5)
    expect(y.missingDoses).toBe(1)
    expect(y.ratio).toBe(0.75)
  })

  it('counts only its own compound from its own vial', () => {
    const y = vialYield(vial, [
      dose(2),
      dose(5, { compound_id: 'ipamorelin' }),
      dose(5, { inventory_id: 'other' }),
    ])
    expect(y.drawnMg).toBe(2)
    expect(y.doses).toBe(1)
  })

  it('reads a shortfall under a tenth of a dose as rounding, and copes with no doses', () => {
    expect(vialYield(vial, [dose(3.3), dose(3.3), dose(3.3)]).missingDoses).toBe(0)
    const none = vialYield(vial, [])
    expect(none.typicalDoseMg).toBeNull()
    expect(none.missingDoses).toBe(0)
    expect(none.shortMg).toBe(10)
  })
})

describe('finishPatch', () => {
  it('empties, archives and dates the vial with its reason', () => {
    expect(finishPatch('early', new Date(2026, 10, 21, 9))).toEqual({
      remaining_mg: 0,
      archived: true,
      finished_at: '2026-11-21',
      finish_reason: 'early',
    })
  })
})
