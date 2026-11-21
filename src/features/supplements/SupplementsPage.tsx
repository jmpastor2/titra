import { clsx } from 'clsx'
import { addDays, startOfDay } from 'date-fns'
import { ChevronRight, Pill, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { usePatientScope } from '@/app/scope'
import { Meter } from '@/components/kpi/Meter'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/Card'
import { EmptyState, SectionTitle, Skeleton } from '@/components/ui/primitives'
import type { SupplementLogRow, SupplementRow } from '@/data/database.types'
import { useSupplementLogs, useSupplements } from '@/data/hooks'
import { supplementTakes } from '@/domain/supplements/schedule'
import { supplementAmount } from '@/features/day/supplementText'
import { useLocale } from '@/lib/useLocale'
import { useNow } from '@/lib/useNow'
import { SUPPLEMENT_PRESETS, type SupplementPreset } from './presets'
import { SupplementSheet } from './SupplementSheet'

/** Days the per-supplement constancy is measured over. */
const CONSTANCY_DAYS = 14

/**
 * Takes marked against takes planned over the last two weeks, today's open ones aside, and
 * never before the day the supplement was added.
 */
function constancy(s: SupplementRow, logs: readonly SupplementLogRow[], now: Date) {
  let planned = 0
  let taken = 0
  const since = s.created_at ? startOfDay(new Date(s.created_at)) : null
  for (let i = 0; i < CONSTANCY_DAYS; i++) {
    const day = addDays(startOfDay(now), -i)
    if (since && day < since) break
    for (const take of supplementTakes([s], logs, day, now)) {
      if (take.extra || take.status === 'upcoming' || take.status === 'due') continue
      planned++
      if (take.status === 'taken') taken++
    }
  }
  return { planned, taken }
}

type Editing = { supplement: SupplementRow | null; preset?: SupplementPreset } | null

/**
 * Suplementos: the vitamins, minerals and the rest taken by mouth, each with its schedule and
 * how constant it has been. They appear in Mi día, where each take is a tick. To start, the
 * usual ones are a tap away (name and unit only: the amount is the person's).
 */
export function SupplementsPage() {
  const { t } = useTranslation()
  const { patientId, readOnly } = usePatientScope()
  const now = useNow()
  const supplements = useSupplements(patientId)
  const logs = useSupplementLogs(patientId, CONSTANCY_DAYS + 1)
  const [editing, setEditing] = useState<Editing>(null)

  const list = supplements.data ?? []
  const active = list.filter((s) => s.active)
  const paused = list.filter((s) => !s.active)
  const names = new Set(list.map((s) => s.name.toLowerCase()))
  const suggestions = SUPPLEMENT_PRESETS.filter((p) => !names.has(p.name.toLowerCase()))

  return (
    <div className="pb-6">
      <PageHeader
        eyebrow={t('supplements.eyebrow')}
        title={t('supplements.title')}
        large
        back="/more"
        action={
          !readOnly && (
            <button
              type="button"
              aria-label={t('supplements.add')}
              onClick={() => setEditing({ supplement: null })}
              className="grid size-11 place-items-center rounded-full bg-ink text-canvas outline-none transition hover:opacity-90 active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-signal/60"
            >
              <Plus className="size-5" aria-hidden />
            </button>
          )
        }
      />

      {supplements.isPending ? (
        <Skeleton className="h-[220px] w-full rounded-card" />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Pill className="size-7" />}
            title={t('supplements.empty')}
            description={t('supplements.emptyHint')}
          />
        </Card>
      ) : (
        <>
          {[
            { key: 'active', title: t('supplements.sectionActive'), rows: active },
            { key: 'paused', title: t('supplements.sectionPaused'), rows: paused },
          ].map(
            (g) =>
              g.rows.length > 0 && (
                <section key={g.key} className="mb-4">
                  <SectionTitle>
                    {g.title} · {g.rows.length}
                  </SectionTitle>
                  <ul className="card divide-y divide-line">
                    {g.rows.map((s) => (
                      <SupplementItem
                        key={s.id}
                        supplement={s}
                        logs={logs.data ?? []}
                        now={now}
                        readOnly={readOnly}
                        onEdit={() => setEditing({ supplement: s })}
                      />
                    ))}
                  </ul>
                </section>
              ),
          )}
          <div className="mb-4 flex justify-center">
            <Link to="/day" className="tap-link text-[13.5px] font-semibold text-signal">
              {t('supplements.toDay')}
            </Link>
          </div>
        </>
      )}

      {!readOnly && suggestions.length > 0 && (
        <section className="mt-2">
          {[
            {
              key: 'gym',
              title: t('supplements.suggestionsGym'),
              rows: suggestions.filter((p) => p.kind === 'sport'),
            },
            {
              key: 'health',
              title: t('supplements.suggestionsHealth'),
              rows: suggestions.filter((p) => p.kind !== 'sport'),
            },
          ].map(
            (g) =>
              g.rows.length > 0 && (
                <div key={g.key} className="mb-4">
                  <SectionTitle>{g.title}</SectionTitle>
                  <div className="flex flex-wrap gap-2">
                    {g.rows.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => setEditing({ supplement: null, preset: p })}
                        className="flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-panel-2 px-3.5 text-[13.5px] font-medium outline-none transition hover:border-line-strong active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-signal/60"
                      >
                        <Plus className="size-3.5 text-muted" aria-hidden />
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              ),
          )}
          <p className="px-1 text-[12px] leading-snug text-muted">{t('supplements.disclaimer')}</p>
        </section>
      )}

      {editing && (
        <SupplementSheet
          supplement={editing.supplement}
          preset={editing.preset}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function SupplementItem({
  supplement: s,
  logs,
  now,
  readOnly,
  onEdit,
}: {
  supplement: SupplementRow
  logs: readonly SupplementLogRow[]
  now: Date
  readOnly: boolean
  onEdit: () => void
}) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const c = useMemo(() => constancy(s, logs, now), [s, logs, now])
  const days =
    s.weekdays.length === 0
      ? t('supplements.everyDay')
      : s.weekdays
          .map((iso) =>
            new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : 'en-US', {
              weekday: 'short',
            }).format(new Date(2026, 2, 1 + iso)),
          )
          .join(' ')
  const pct = c.planned > 0 ? Math.round((c.taken / c.planned) * 100) : null

  return (
    <li>
      <button
        type="button"
        disabled={readOnly}
        onClick={onEdit}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left outline-none transition active:bg-panel-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-signal/60"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 break-words text-[15px] font-semibold leading-snug">
              {s.name}
            </span>
            {pct !== null && (
              <span
                className={clsx(
                  'readout shrink-0 text-[13px] font-semibold',
                  pct < 70 ? 'text-warn' : 'text-ink-2',
                )}
              >
                {pct} %
              </span>
            )}
          </span>
          <span className="readout mt-0.5 block text-[12.5px] text-muted">
            {[supplementAmount(s, locale), days, s.times.join(' · ')].filter(Boolean).join(' · ')}
          </span>
          {pct !== null && (
            <Meter
              className="mt-2"
              value={c.taken}
              max={c.planned}
              height={4}
              color={pct < 70 ? 'var(--warn)' : 'var(--signal)'}
              label={t('supplements.constancyAria', { taken: c.taken, planned: c.planned })}
            />
          )}
        </span>
        {!readOnly && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />}
      </button>
    </li>
  )
}
