/**
 * The end of a vial: what it really gave, and the change that closes it. Pure; see vialEnd.test.ts.
 *
 * A vial that "runs out early" is common: the count (total mg ÷ dose) says one number of doses
 * and the vial gives fewer, because of dead space in the syringe, a little lost at each draw,
 * bubbles or a reading that was a hair over. Saying so keeps the stock honest and, over several
 * vials, shows how much each draw really costs.
 */
import { format } from 'date-fns'
import type { DoseRow, FinishReason, InventoryRow } from '@/data/database.types'

export const FINISH_REASONS: readonly FinishReason[] = ['early', 'used_up', 'expired', 'lost']

export interface VialYield {
  /** mg of the vial's own compound drawn from it, as logged. */
  drawnMg: number
  /** Doses logged from it. */
  doses: number
  /** What the label said it held. */
  totalMg: number
  /** What the count still expected when it ran out; 0 when it gave all it should. */
  shortMg: number
  /** The usual dose drawn from it (the median), null with no doses. */
  typicalDoseMg: number | null
  /** Whole doses the shortfall amounts to at the usual dose. */
  missingDoses: number
  /** drawnMg ÷ totalMg, 0..1. */
  ratio: number
}

const median = (xs: readonly number[]): number | null => {
  if (xs.length === 0) return null
  const s = xs.toSorted((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/**
 * What a vial gave, from the doses logged against it. Only rows of its own compound count: a
 * blend vial logs one row per part, and the parts come out together.
 */
export function vialYield(
  vial: Pick<InventoryRow, 'id' | 'compound_id' | 'total_mg'>,
  doses: readonly Pick<DoseRow, 'inventory_id' | 'compound_id' | 'dose_mg'>[],
): VialYield {
  const mine = doses
    .filter((d) => d.inventory_id === vial.id && d.compound_id === vial.compound_id)
    .map((d) => Number(d.dose_mg))
    .filter((mg) => mg > 0)
  const totalMg = Number(vial.total_mg)
  const drawnMg = mine.reduce((sum, mg) => sum + mg, 0)
  const shortMg = Math.max(0, totalMg - drawnMg)
  const typicalDoseMg = median(mine)
  return {
    drawnMg,
    doses: mine.length,
    totalMg,
    shortMg,
    typicalDoseMg,
    // A shortfall smaller than a tenth of a dose is rounding, not a missing dose.
    missingDoses: typicalDoseMg ? Math.floor(shortMg / typicalDoseMg + 0.1) : 0,
    ratio: totalMg > 0 ? Math.min(1, drawnMg / totalMg) : 0,
  }
}

/** The fields that close a vial: nothing left, out of the day-to-day, and how it ended. */
export function finishPatch(reason: FinishReason, on: Date) {
  return {
    remaining_mg: 0,
    archived: true,
    finished_at: format(on, 'yyyy-MM-dd'),
    finish_reason: reason,
  } satisfies Partial<InventoryRow>
}

/** The same fields as they were, to undo a close. */
export function reopenPatch(vial: InventoryRow) {
  return {
    remaining_mg: vial.remaining_mg,
    archived: vial.archived,
    finished_at: vial.finished_at,
    finish_reason: vial.finish_reason,
  } satisfies Partial<InventoryRow>
}
