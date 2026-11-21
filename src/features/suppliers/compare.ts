/**
 * How each supplier has done for this person, from their own vials: how many, what they cost,
 * the price per mg, and how often a vial ran out early and how much of its label it gave. Pure;
 * see compare.test.ts. Nothing here comes from outside the person's records.
 */
import type { DoseRow, InventoryRow, SupplierRow } from '@/data/database.types'
import { vialYield } from '@/features/inventory/vialEnd'

export interface SupplierStats {
  supplier: SupplierRow
  vials: number
  /** Vials closed with «Se acabó» (any reason). */
  closed: number
  /** Of those, how many ran out early. */
  early: number
  /** Sum of the prices given; null when no vial has a price. */
  spent: number | null
  /** spent ÷ mg of the vials with a price; null without prices. */
  perMg: number | null
  /** Average share of the label the closed vials gave (0..1); null with none closed. */
  yieldRatio: number | null
}

export function supplierStats(
  suppliers: readonly SupplierRow[],
  vials: readonly InventoryRow[],
  doses: readonly DoseRow[],
): SupplierStats[] {
  return suppliers.map((supplier) => {
    const mine = vials.filter((v) => v.supplier_id === supplier.id)
    const priced = mine.filter((v) => v.price !== null)
    const pricedMg = priced.reduce((sum, v) => sum + Number(v.total_mg), 0)
    const spent = priced.length ? priced.reduce((sum, v) => sum + Number(v.price), 0) : null
    const closed = mine.filter((v) => v.finish_reason !== null)
    // Only vials that were used up (early or not) say something about what a vial gives.
    const used = closed.filter((v) => v.finish_reason === 'early' || v.finish_reason === 'used_up')
    return {
      supplier,
      vials: mine.length,
      closed: closed.length,
      early: closed.filter((v) => v.finish_reason === 'early').length,
      spent,
      perMg: spent !== null && pricedMg > 0 ? spent / pricedMg : null,
      yieldRatio: used.length
        ? used.reduce((sum, v) => sum + vialYield(v, doses).ratio, 0) / used.length
        : null,
    }
  })
}

/** The lowest price per mg among suppliers that have one, to mark it. */
export function cheapest(stats: readonly SupplierStats[]): string | null {
  const priced = stats.filter((s) => s.perMg !== null)
  if (priced.length < 2) return null
  return priced.reduce((a, b) => (b.perMg! < a.perMg! ? b : a)).supplier.id
}
