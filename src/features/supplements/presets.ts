import type { SupplementKind, SupplementUnit } from '@/data/database.types'

export const SUPPLEMENT_KINDS: readonly SupplementKind[] = [
  'sport',
  'vitamin',
  'mineral',
  'omega',
  'amino',
  'herbal',
  'other',
]
export const SUPPLEMENT_UNITS: readonly SupplementUnit[] = ['g', 'mg', 'mcg', 'UI', 'caps', 'ml']

/** The unit a kind is usually measured in, so changing the kind suggests it. */
export const KIND_UNIT: Readonly<Record<SupplementKind, SupplementUnit>> = {
  sport: 'g',
  vitamin: 'mg',
  mineral: 'mg',
  omega: 'mg',
  amino: 'g',
  herbal: 'mg',
  other: 'mg',
}

/** A common supplement to start from: name, kind and the unit its label usually uses. No amounts. */
export interface SupplementPreset {
  name: string
  kind: SupplementKind
  unit: SupplementUnit
}

/** Gym first: protein, creatine and the rest are what most people log, almost always in grams. */
export const SUPPLEMENT_PRESETS: readonly SupplementPreset[] = [
  { name: 'Proteína whey', kind: 'sport', unit: 'g' },
  { name: 'Creatina', kind: 'sport', unit: 'g' },
  { name: 'Cafeína', kind: 'sport', unit: 'mg' },
  { name: 'Beta-alanina', kind: 'sport', unit: 'g' },
  { name: 'Citrulina', kind: 'sport', unit: 'g' },
  { name: 'BCAA', kind: 'sport', unit: 'g' },
  { name: 'Glutamina', kind: 'sport', unit: 'g' },
  { name: 'Colágeno', kind: 'sport', unit: 'g' },
  { name: 'Vitamina D3', kind: 'vitamin', unit: 'UI' },
  { name: 'Magnesio', kind: 'mineral', unit: 'mg' },
  { name: 'Hierro', kind: 'mineral', unit: 'mg' },
  { name: 'Omega 3', kind: 'omega', unit: 'mg' },
  { name: 'Zinc', kind: 'mineral', unit: 'mg' },
  { name: 'Vitamina B12', kind: 'vitamin', unit: 'mcg' },
  { name: 'Vitamina C', kind: 'vitamin', unit: 'mg' },
  { name: 'Electrolitos', kind: 'mineral', unit: 'caps' },
]
