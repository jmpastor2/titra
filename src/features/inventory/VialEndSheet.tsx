import { clsx } from 'clsx'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Meter } from '@/components/kpi/Meter'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Vial } from '@/components/ui/primitives'
import type { DoseRow, FinishReason, InventoryRow } from '@/data/database.types'
import { useLocale } from '@/lib/useLocale'
import { fmtMg } from './vialFormat'
import { FINISH_REASONS, vialYield } from './vialEnd'
import { vialLook } from './vials'

/**
 * «Ups, se acabó»: close a vial and say how. It opens on «antes de tiempo», the usual case, and
 * shows what the vial really gave against its label, so the shortfall is a number and not a
 * feeling. Saving empties and archives it; the caller offers to undo.
 */
export function VialEndSheet({
  vial,
  doses,
  saving,
  onClose,
  onConfirm,
}: {
  vial: InventoryRow
  /** Doses logged in the window the app keeps; only those drawn from this vial count. */
  doses: readonly DoseRow[]
  saving: boolean
  onClose: () => void
  onConfirm: (reason: FinishReason) => void
}) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const [reason, setReason] = useState<FinishReason>('early')
  const y = useMemo(() => vialYield(vial, doses), [vial, doses])
  const pct = Math.round(y.ratio * 100)

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('vialEnd.title')}
      footer={
        <Button block size="lg" loading={saving} onClick={() => onConfirm(reason)}>
          {t('vialEnd.confirm')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 py-1">
        <div className="flex items-start gap-3">
          <Vial {...vialLook(vial)} size={44} />
          <div className="min-w-0 flex-1">
            <p className="break-words text-[15px] font-semibold leading-snug">{vial.label}</p>
            <p className="readout mt-0.5 text-[12.5px] text-muted">
              {t('vialEnd.gave', {
                drawn: fmtMg(y.drawnMg, locale),
                total: fmtMg(y.totalMg, locale),
                count: y.doses,
              })}
            </p>
          </div>
          <span className="readout text-[22px] font-semibold leading-none">
            {pct}
            <span className="ml-0.5 font-sans text-[12px] font-medium text-muted">%</span>
          </span>
        </div>
        <Meter value={pct} max={100} color={pct < 90 ? 'var(--warn)' : 'var(--signal)'} />

        <div role="radiogroup" aria-label={t('vialEnd.how')} className="flex flex-col gap-2">
          <span className="spec">{t('vialEnd.how')}</span>
          {FINISH_REASONS.map((r) => {
            const on = r === reason
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setReason(r)}
                className={clsx(
                  'flex min-h-12 items-center gap-3 rounded-control border px-3.5 py-2.5 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-signal/60',
                  on ? 'border-signal/45 bg-signal-soft' : 'border-line hover:border-line-strong',
                )}
              >
                <span
                  aria-hidden
                  className={clsx(
                    'grid size-5 shrink-0 place-items-center rounded-full border-2',
                    on ? 'border-signal' : 'border-line-strong',
                  )}
                >
                  {on && <span className="size-2.5 rounded-full bg-signal" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold leading-snug">
                    {t(`vialEnd.reason.${r}`)}
                  </span>
                  <span className="block text-[12.5px] leading-snug text-muted">
                    {t(`vialEnd.reasonHint.${r}`)}
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        {/* Only for the early case: what was missing and why it usually happens. */}
        <p
          aria-live="polite"
          className="min-h-[3lh] text-[13px] leading-snug text-ink-2"
          hidden={reason !== 'early'}
        >
          {y.missingDoses > 0 && y.typicalDoseMg
            ? t('vialEnd.short', {
                mg: fmtMg(y.shortMg, locale),
                count: y.missingDoses,
                dose: fmtMg(y.typicalDoseMg, locale),
              })
            : t('vialEnd.shortNone')}{' '}
          {t('vialEnd.why')}
        </p>
      </div>
    </Sheet>
  )
}
