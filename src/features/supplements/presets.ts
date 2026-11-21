import type { SupplementKind, SupplementUnit } from '@/data/database.types'

export const SUPPLEMENT_KINDS: readonly SupplementKind[] = [
  'vitamin',
  'mineral',
  'omega',
  'amino',
  'herbal',
  'other',
]
export const SUPPLEMENT_UNITS: readonly SupplementUnit[] = ['mg', 'mcg', 'g', 'UI', 'caps', 'ml']

/** A common supplement to start from: name, kind and the unit its label usually uses. No amounts. */
export interface SupplementPreset {
  name: string
  kind: SupplementKind
  unit: SupplementUnit
}

export const SUPPLEMENT_PRESETS: readonly SupplementPreset[] = [
  { name: 'Vitamina D3', kind: 'vitamin', unit: 'UI' },
  { name: 'Magnesio', kind: 'mineral', unit: 'mg' },
  { name: 'Hierro', kind: 'mineral', unit: 'mg' },
  { name: 'Omega 3', kind: 'omega', unit: 'mg' },
  { name: 'Zinc', kind: 'mineral', unit: 'mg' },
  { name: 'Vitamina B12', kind: 'vitamin', unit: 'mcg' },
  { name: 'Vitamina C', kind: 'vitamin', unit: 'mg' },
  { name: 'Creatina', kind: 'amino', unit: 'g' },
  { name: 'Electrolitos', kind: 'mineral', unit: 'caps' },
]
