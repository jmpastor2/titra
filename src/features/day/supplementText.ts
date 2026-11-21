import type { SupplementRow } from '@/data/database.types'
import { fmtNumber, type Locale } from '@/lib/format'

/** «300 mg», «2 cápsulas», «1000 UI»; empty when no amount was given. */
export function supplementAmount(
  s: Pick<SupplementRow, 'amount' | 'unit'>,
  locale: Locale,
): string {
  if (s.amount === null) return ''
  const n = fmtNumber(Number(s.amount), locale, 2)
  if (s.unit !== 'caps') return `${n} ${s.unit}`
  const one = Number(s.amount) === 1
  if (locale === 'es') return `${n} ${one ? 'cápsula' : 'cápsulas'}`
  return `${n} ${one ? 'capsule' : 'capsules'}`
}
