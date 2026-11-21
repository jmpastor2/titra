import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Meter } from '@/components/kpi/Meter'
import { toTimeInputValue as hhmm } from '@/lib/format'
import { useDay } from './useDay'

/** Supplements still to tick, at most, so the card stays one glance. */
const MAX_TICKS = 3

/**
 * Hoy's door to Mi día: how the day is going (taken of planned, what is left) and the
 * supplements still to take, each a tick right here. The whole header opens the full day.
 */
export function DayCard({ now, readOnly }: { now: Date; readOnly: boolean }) {
  const { t } = useTranslation()
  const day = useDay(now, now)
  const { taken, total, left, missed } = day.summary
  if (day.pending || total === 0) return null

  const open = day.entries
    .flatMap((e) =>
      e.kind === 'supplement' && e.status !== 'taken' && e.status !== 'missed' ? [e] : [],
    )
    .slice(0, MAX_TICKS)

  return (
    <section className="card fade-up" aria-label={t('day.title')}>
      <Link
        to="/day"
        className="flex items-center gap-3 rounded-t-[inherit] px-4 pb-3 pt-4 outline-none transition active:bg-panel-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-signal/60"
      >
        <span className="min-w-0 flex-1">
          <span className="spec">{t('day.title')}</span>
          <span className="mt-1 flex items-baseline gap-2">
            <span className="readout text-[24px] font-semibold leading-none">
              {taken}
              <span className="ml-0.5 font-sans text-[14px] font-medium text-muted">/ {total}</span>
            </span>
            <span className="text-[13px] text-ink-2">
              {left > 0
                ? t('day.left', { count: left })
                : missed > 0
                  ? t('day.missed', { count: missed })
                  : t('day.allDone')}
            </span>
          </span>
          <Meter className="mt-2.5" value={taken} max={total} height={4} />
        </span>
        <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-signal">
          {t('day.seeWeek')}
          <ChevronRight className="size-4" aria-hidden />
        </span>
      </Link>
      {!readOnly && open.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {open.map((e) => (
            <li key={e.key} className="flex items-center gap-3 px-4 py-1.5">
              <span className="readout w-11 shrink-0 text-[13px] text-muted">{hhmm(e.at)}</span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium">
                {e.take.supplement.name}
              </span>
              <button
                type="button"
                role="checkbox"
                aria-checked={false}
                aria-label={t('day.markAria', { name: e.take.supplement.name })}
                onClick={() => day.toggle(e.take, true)}
                className="group grid size-11 shrink-0 place-items-center outline-none"
              >
                <span className="size-6 rounded-full border-2 border-line-strong transition group-hover:border-signal group-focus-visible:ring-2 group-focus-visible:ring-signal/60 group-active:scale-90" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
