import { clsx } from 'clsx'
import { ExternalLink, Pencil, Plus, Star, Store } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePatientScope } from '@/app/scope'
import { Meter } from '@/components/kpi/Meter'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/Card'
import { EmptyState, SectionTitle, Skeleton } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/Toast'
import type { SupplierRow } from '@/data/database.types'
import { useDoses, useInventory, useSetFavoriteSupplier, useSuppliers } from '@/data/hooks'
import { fmtMoney, fmtNumber } from '@/lib/format'
import { useLocale } from '@/lib/useLocale'
import { cheapest, supplierStats, type SupplierStats } from './compare'
import { SupplierSheet } from './SupplierSheet'
import { hostOf } from './url'

/**
 * Proveedores: the places the person buys from, their own links and notes, one marked as
 * favourite, and how each has really done — price per mg and how much of its label a vial
 * gave — from the vials linked to it. The app never lists or suggests a supplier.
 */
export function SuppliersPage() {
  const { t } = useTranslation()
  const { patientId, readOnly } = usePatientScope()
  const { toast } = useToast()
  const suppliers = useSuppliers(patientId)
  const vials = useInventory(patientId, true)
  const doses = useDoses(patientId)
  const favorite = useSetFavoriteSupplier(patientId)
  const [editing, setEditing] = useState<SupplierRow | null | 'new'>(null)

  const stats = useMemo(
    () => supplierStats(suppliers.data ?? [], vials.data ?? [], doses.data ?? []),
    [suppliers.data, vials.data, doses.data],
  )
  const best = cheapest(stats)
  const comparable = stats.filter((s) => s.perMg !== null || s.yieldRatio !== null)

  function star(s: SupplierRow) {
    favorite.mutate(s.favorite ? null : s.id, {
      onSuccess: () =>
        toast(
          s.favorite ? t('suppliers.unfavorited') : t('suppliers.favorited', { name: s.name }),
          'info',
        ),
      onError: () => toast(t('common.error'), 'error'),
    })
  }

  return (
    <div className="pb-6">
      <PageHeader
        eyebrow={t('suppliers.eyebrow')}
        title={t('suppliers.title')}
        large
        back="/more"
        action={
          !readOnly && (
            <button
              type="button"
              aria-label={t('suppliers.add')}
              onClick={() => setEditing('new')}
              className="grid size-11 place-items-center rounded-full bg-ink text-canvas outline-none transition hover:opacity-90 active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-signal/60"
            >
              <Plus className="size-5" aria-hidden />
            </button>
          )
        }
      />

      {suppliers.isPending ? (
        <Skeleton className="h-[220px] w-full rounded-card" />
      ) : stats.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Store className="size-7" />}
            title={t('suppliers.empty')}
            description={t('suppliers.emptyHint')}
          />
        </Card>
      ) : (
        <>
          {comparable.length >= 2 && <CompareCard stats={comparable} best={best} />}
          <SectionTitle>{t('suppliers.yours', { count: stats.length })}</SectionTitle>
          <div className="flex flex-col gap-3">
            {stats.map((s) => (
              <SupplierCard
                key={s.supplier.id}
                stats={s}
                cheapest={s.supplier.id === best}
                readOnly={readOnly}
                onStar={() => star(s.supplier)}
                onEdit={() => setEditing(s.supplier)}
              />
            ))}
          </div>
          <p className="mt-4 px-1 text-[12px] leading-snug text-muted">{t('suppliers.howTo')}</p>
        </>
      )}

      {editing && (
        <SupplierSheet
          supplier={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function SupplierCard({
  stats: s,
  cheapest: isCheapest,
  readOnly,
  onStar,
  onEdit,
}: {
  stats: SupplierStats
  cheapest: boolean
  readOnly: boolean
  onStar: () => void
  onEdit: () => void
}) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const { supplier } = s

  return (
    <Card className={clsx(supplier.favorite && 'ring-1 ring-signal/40')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words text-[17px] font-semibold leading-snug">{supplier.name}</h3>
            {supplier.favorite && (
              <span className="spec rounded-full bg-signal-soft px-2 py-0.5 text-signal">
                {t('suppliers.favorite')}
              </span>
            )}
          </div>
          {supplier.url && (
            <a
              href={supplier.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="tap-link mt-0.5 inline-flex min-h-11 items-center gap-1 text-[13.5px] font-semibold text-signal"
            >
              {hostOf(supplier.url)}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
        {!readOnly && (
          <>
            <button
              type="button"
              aria-pressed={supplier.favorite}
              aria-label={t('suppliers.favoriteAria', { name: supplier.name })}
              onClick={onStar}
              className="grid size-11 shrink-0 place-items-center rounded-full outline-none transition hover:bg-panel-2 active:scale-95 focus-visible:ring-2 focus-visible:ring-signal/60"
            >
              <Star
                className={clsx(
                  'size-5',
                  supplier.favorite ? 'fill-signal text-signal' : 'text-muted',
                )}
                aria-hidden
              />
            </button>
            <button
              type="button"
              aria-label={t('suppliers.editAria', { name: supplier.name })}
              onClick={onEdit}
              className="grid size-11 shrink-0 place-items-center rounded-full text-muted outline-none transition hover:bg-panel-2 hover:text-ink active:scale-95 focus-visible:ring-2 focus-visible:ring-signal/60"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          </>
        )}
      </div>

      {supplier.notes && (
        <p className="mt-2 whitespace-pre-line break-words text-[13.5px] leading-snug text-ink-2">
          {supplier.notes}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3">
        <Figure label={t('suppliers.vials')} value={String(s.vials)} />
        <Figure
          label={t('suppliers.perMg')}
          value={s.perMg !== null ? fmtMoney(s.perMg, locale) : '—'}
          tone={isCheapest ? 'signal' : undefined}
        />
        <Figure
          label={t('suppliers.yield')}
          value={s.yieldRatio !== null ? `${Math.round(s.yieldRatio * 100)} %` : '—'}
          tone={s.yieldRatio !== null && s.yieldRatio < 0.85 ? 'warn' : undefined}
        />
      </dl>
      {s.closed > 0 && (
        <p className="readout mt-2 text-[12px] text-muted">
          {t('suppliers.earlyCount', { early: s.early, count: s.closed })}
          {s.spent !== null &&
            ` · ${t('suppliers.spent', { value: fmtMoney(s.spent, locale, 0) })}`}
        </p>
      )}
    </Card>
  )
}

function Figure({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'signal' | 'warn'
}) {
  return (
    <div className="min-w-0">
      <dt className="spec">{label}</dt>
      <dd
        className={clsx(
          'readout mt-1 truncate text-[17px] font-semibold',
          tone === 'signal' && 'text-signal',
          tone === 'warn' && 'text-warn',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

/** Side by side: price per mg (lower is better) and what a vial really gives (higher is better). */
function CompareCard({ stats, best }: { stats: readonly SupplierStats[]; best: string | null }) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const maxPerMg = Math.max(...stats.map((s) => s.perMg ?? 0))

  return (
    <Card className="mb-4">
      <span className="spec">{t('suppliers.compare')}</span>
      <ul className="mt-3 flex flex-col gap-4">
        {stats.map((s) => (
          <li key={s.supplier.id}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-[14.5px] font-semibold">
                {s.supplier.favorite && (
                  <Star className="mr-1 inline size-3.5 fill-signal text-signal" aria-hidden />
                )}
                {s.supplier.name}
              </span>
              <span className="readout shrink-0 text-[13px] text-ink-2">
                {s.perMg !== null ? `${fmtMoney(s.perMg, locale)}/mg` : '—'}
                {' · '}
                {s.yieldRatio !== null
                  ? t('suppliers.gives', { pct: fmtNumber(s.yieldRatio * 100, locale, 0) })
                  : '—'}
              </span>
            </div>
            {s.perMg !== null && maxPerMg > 0 && (
              <Meter
                className="mt-1.5"
                value={s.perMg}
                max={maxPerMg}
                height={4}
                color={s.supplier.id === best ? 'var(--signal)' : 'var(--line-strong)'}
                label={t('suppliers.perMgAria', { value: fmtMoney(s.perMg, locale) })}
              />
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] leading-snug text-muted">{t('suppliers.compareHint')}</p>
    </Card>
  )
}
