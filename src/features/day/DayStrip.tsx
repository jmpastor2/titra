import { clsx } from 'clsx'
import { addDays, addWeeks, isSameDay, startOfISOWeek } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { fmtDate } from '@/lib/format'
import { useLocale } from '@/lib/useLocale'
import type { DaySummary } from './dayEntries'

/**
 * The week of the chosen day, Monday to Sunday, to jump between days. Each day carries a hair
 * of its own progress: filled for what was taken, faint for what is planned, so a glance at the
 * week shows the gaps. The arrows beside the dates move a week; the chosen day is the solid
 * one, today is underlined. Seven days fill the width so each stays a 44 px target at 320 px.
 */
export function DayStrip({
  day,
  today,
  summaryOf,
  onPick,
}: {
  day: Date
  today: Date
  /** Taken and planned for any day of the strip. */
  summaryOf: (d: Date) => DaySummary
  onPick: (d: Date) => void
}) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const monday = startOfISOWeek(day)
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const sunday = week[6]!

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <ArrowButton label={t('day.prevWeek')} onClick={() => onPick(addWeeks(day, -1))}>
          <ChevronLeft className="size-4" aria-hidden />
        </ArrowButton>
        <span className="readout text-[13px] font-medium text-ink-2">
          {fmtDate(monday, locale, 'd MMM')} – {fmtDate(sunday, locale, 'd MMM')}
        </span>
        <ArrowButton label={t('day.nextWeek')} onClick={() => onPick(addWeeks(day, 1))}>
          <ChevronRight className="size-4" aria-hidden />
        </ArrowButton>
      </div>
      <div role="group" aria-label={t('day.week')} className="grid grid-cols-7 gap-[2px]">
        {week.map((d) => {
          const on = isSameDay(d, day)
          const isToday = isSameDay(d, today)
          const s = summaryOf(d)
          const done = s.total > 0 ? s.taken / s.total : 0
          return (
            <button
              key={d.getTime()}
              type="button"
              aria-pressed={on}
              aria-label={`${fmtDate(d, locale, 'EEEE d MMMM')} · ${t('day.stripAria', { taken: s.taken, total: s.total })}`}
              onClick={() => onPick(d)}
              className={clsx(
                'flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 rounded-control px-0.5 pb-2 pt-1.5 outline-none transition active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-signal/60',
                on ? 'bg-ink text-canvas' : 'text-ink-2 hover:bg-panel-2',
              )}
            >
              <span
                className={clsx(
                  'text-[11px] font-medium uppercase tracking-wide',
                  on ? 'opacity-70' : 'text-muted',
                )}
              >
                {fmtDate(d, locale, 'EEEEE')}
              </span>
              <span
                className={clsx(
                  'readout text-[17px] font-semibold leading-none',
                  isToday && !on && 'underline decoration-signal decoration-2 underline-offset-4',
                )}
              >
                {d.getDate()}
              </span>
              <span
                aria-hidden
                className={clsx(
                  'mt-0.5 h-[3px] w-6 overflow-hidden rounded-full',
                  s.total === 0 ? 'opacity-0' : on ? 'bg-canvas/25' : 'bg-line-strong/60',
                )}
              >
                <span
                  className={clsx('block h-full rounded-full', on ? 'bg-canvas' : 'bg-signal')}
                  style={{ width: `${Math.round(done * 100)}%` }}
                />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ArrowButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-full text-muted outline-none transition hover:bg-panel-2 hover:text-ink active:scale-95 focus-visible:ring-2 focus-visible:ring-signal/60"
    >
      {children}
    </button>
  )
}
