/** What an administration means at the syringe, given the vials in use. Shared by Hoy and Mi día. */
import type { InventoryRow } from '@/data/database.types'
import { planDraw } from '@/domain/dosing/draw'
import type { StackComponent } from '@/domain/types'
import {
  activeVial,
  concentrationFor,
  drawPartFor,
  lastUseDay,
  pastUse,
  remainingOf,
} from '@/features/inventory/vials'

/** How an administration is drawn up, when every compound has a reconstituted vial. */
export function drawPlan(doses: readonly StackComponent[], vials: readonly InventoryRow[]) {
  const plan = planDraw(doses.map((d) => drawPartFor(vials, d.compoundId, d.doseMg)))
  return plan && plan.unknown.length === 0 ? plan : null
}

/** How the reconstituted vial a dose comes from stands (the lead compound's). */
export interface VialStanding {
  /** Doses like this one left in it. */
  left: number
  /** The last day it could be used, when that day has gone by. */
  expired: Date | null
}

export function vialStanding(
  doses: readonly StackComponent[],
  vials: readonly InventoryRow[],
  now: Date,
): VialStanding | null {
  const lead = doses[0]
  if (!lead || !(lead.doseMg > 0)) return null
  const vial = activeVial(vials, lead.compoundId, lead.doseMg, now)
  if (!vial || !concentrationFor(vial, lead.compoundId)) return null
  return {
    left: Math.floor(remainingOf(vial, lead.compoundId) / lead.doseMg + 1e-6),
    expired: pastUse(vial, now) ? lastUseDay(vial) : null,
  }
}

export const unitsToDraw = (doses: readonly StackComponent[], vials: readonly InventoryRow[]) =>
  drawPlan(doses, vials)?.totalUnits ?? null
