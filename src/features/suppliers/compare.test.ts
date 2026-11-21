import { describe, expect, it } from 'vitest'
import type { DoseRow, InventoryRow, SupplierRow } from '@/data/database.types'
import { cheapest, supplierStats } from './compare'

const supplier = (id: string): SupplierRow => ({
  id,
  patient_id: 'p',
  name: id,
  url: null,
  notes: null,
  favorite: false,
  created_at: '',
  updated_at: '',
})
const vial = (id: string, over: Partial<InventoryRow>): InventoryRow =>
  ({
    id,
    patient_id: 'p',
    compound_id: 'mots-c',
    total_mg: 10,
    remaining_mg: 0,
    supplier_id: 'a',
    price: null,
    finish_reason: null,
    ...over,
  }) as InventoryRow
const dose = (inventoryId: string, mg: number) =>
  ({ inventory_id: inventoryId, compound_id: 'mots-c', dose_mg: mg }) as DoseRow

describe('supplierStats', () => {
  it('adds up vials, spend, price per mg and how the closed ones went', () => {
    const [a] = supplierStats(
      [supplier('a')],
      [
        vial('v1', { price: 40, finish_reason: 'early' }),
        vial('v2', { price: 60, finish_reason: 'used_up' }),
        vial('v3', {}),
      ],
      [dose('v1', 8), dose('v2', 10)],
    )
    expect(a).toMatchObject({ vials: 3, closed: 2, early: 1, spent: 100 })
    expect(a!.perMg).toBe(5)
    expect(a!.yieldRatio).toBeCloseTo(0.9)
  })

  it('has no figures for a supplier without prices or closed vials', () => {
    const [b] = supplierStats([supplier('b')], [], [])
    expect(b).toMatchObject({ vials: 0, spent: null, perMg: null, yieldRatio: null })
  })
})

describe('cheapest', () => {
  it('needs two priced suppliers to name one', () => {
    const stats = supplierStats(
      [supplier('a'), supplier('b')],
      [vial('v1', { price: 50 }), vial('v2', { price: 30, supplier_id: 'b' })],
      [],
    )
    expect(cheapest(stats)).toBe('b')
    expect(cheapest(stats.slice(0, 1))).toBeNull()
  })
})
