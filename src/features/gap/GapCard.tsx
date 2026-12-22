import { clsx } from 'clsx'
import { Check, CirclePause, SkipForward, Syringe } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SubstanceDot } from '@/components/ui/primitives'
import { compoundColor } from '@/content/substanceColor'
import { ActionList } from '@/features/doses/ActionList'
import { fmtDate } from '@/lib/format'
import { useLocale } from '@/lib/useLocale'
import type { DoseGap } from './gap'
import { useDoseGaps } from './useDoseGaps'

/**
 * "Llevas 36 días sin apuntar": asked once, on Hoy, with the three things that can have
 * happened. With several plans in the same gap one answer does for all of them; tapping a plan
 * leaves it out, to answer about it apart. Nothing at all while the log keeps up.
 */
export function GapCard({ now }: { now: Date }) {
  const { t } = useTranslation()
  const { gaps, busy, stopped, took, skipped } = useDoseGaps(now)
  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set())
  if (gaps.length === 0) return null

  const several = gaps.length > 1
  const picked = several ? gaps.filter((g) => !left.has(g.key)) : gaps
  const doses = picked.reduce((n, g) => n + g.missed.length, 0)
  const toggle = (key: string) =>
    setLeft((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })

  return (
    <section className="card fade-up p-4" aria-labelledby="gap-title">
      <h2 id="gap-title" className="font-display text-[20px] font-semibold leading-snug">
        {t('gap.title', { count: gaps[0]!.days })}
      </h2>
      <p className="mt-1 text-[14px] leading-snug text-ink-2">{t('gap.ask')}</p>

      <ul className="mt-3 divide-y divide-line border-y border-line">
        {gaps.map((g) => (
          <li key={g.key}>
            {several ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={!left.has(g.key)}
                onClick={() => toggle(g.key)}
                className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-signal/60"
              >
                <GapLine gap={g} />
                <span
                  aria-hidden
                  className={clsx(
                    'grid size-6 shrink-0 place-items-center rounded-full transition-colors',
                    left.has(g.key) ? 'border-2 border-line-strong' : 'bg-ink text-canvas',
                  )}
                >
                  {!left.has(g.key) && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              </button>
            ) : (
              <div className="flex min-h-[56px] items-center py-2">
                <GapLine gap={g} />
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* While it is being written, or with every plan left out, there is nothing to answer. */}
      <div
        className={clsx('transition-opacity', (busy || !picked.length) && 'opacity-40')}
        inert={busy || !picked.length}
      >
        <ActionList
          items={[
            {
              key: 'stopped',
              icon: CirclePause,
              title: t('gap.stopped'),
              hint: t('gap.stoppedHint'),
              onClick: () => void stopped(picked),
            },
            {
              key: 'took',
              icon: Syringe,
              title: t('gap.took'),
              hint: t('gap.tookHint', { count: doses }),
              onClick: () => void took(picked),
            },
            {
              key: 'skipped',
              icon: SkipForward,
              title: t('gap.skipped'),
              hint: t('gap.skippedHint'),
              onClick: () => void skipped(picked),
            },
          ]}
        />
      </div>
    </section>
  )
}

function GapLine({ gap }: { gap: DoseGap }) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const count = gap.missed.length
  return (
    <span className="flex min-w-0 flex-1 items-start gap-2">
      <span className="mt-[7px]" aria-hidden>
        <SubstanceDot color={compoundColor(gap.protocol.compound_id)} />
      </span>
      <span className="min-w-0">
        <span className="block break-words text-[15px] font-semibold leading-snug">
          {gap.protocol.name}
        </span>
        <span className="block text-[12.5px] leading-snug text-muted">
          {gap.last
            ? t('gap.since', { count, date: fmtDate(gap.last, locale, 'EEE d MMM') })
            : t('gap.never', { count })}
        </span>
      </span>
    </span>
  )
}
