import { clsx } from 'clsx'
import { Clock, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePatientScope } from '@/app/scope'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { Sheet } from '@/components/ui/Sheet'
import { ToggleRow } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/Toast'
import type { SupplementKind, SupplementRow, SupplementUnit } from '@/data/database.types'
import { useDeleteSupplement, useSaveSupplement } from '@/data/hooks'
import { useLocale } from '@/lib/useLocale'
import { ChoicePills } from '@/features/inventory/ChoicePills'
import { KIND_UNIT, SUPPLEMENT_KINDS, SUPPLEMENT_UNITS, type SupplementPreset } from './presets'

/** ISO weekdays, Monday first. */
const WEEK = [1, 2, 3, 4, 5, 6, 7] as const
const MAX_TIMES = 6

interface Draft {
  name: string
  kind: SupplementKind
  amount: string
  unit: SupplementUnit
  times: string[]
  weekdays: number[]
  active: boolean
  notes: string
}

const draftOf = (s: SupplementRow | null, preset?: SupplementPreset): Draft => ({
  name: s?.name ?? preset?.name ?? '',
  kind: s?.kind ?? preset?.kind ?? 'sport',
  amount: s?.amount != null ? String(s.amount) : '',
  unit: s?.unit ?? preset?.unit ?? 'g',
  times: s?.times.length ? [...s.times] : ['09:00'],
  weekdays: s ? [...s.weekdays] : [],
  active: s?.active ?? true,
  notes: s?.notes ?? '',
})

/**
 * Add or edit a supplement: what it is, how much each take is (optional: it is the person's
 * own label), at what times and on which days. No days ticked means every day.
 */
export function SupplementSheet({
  supplement,
  preset,
  onClose,
}: {
  /** null to add a new one. */
  supplement: SupplementRow | null
  /** Fills name, kind and unit when adding from a suggestion. */
  preset?: SupplementPreset
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const { patientId } = usePatientScope()
  const { toast } = useToast()
  const save = useSaveSupplement(patientId)
  const remove = useDeleteSupplement(patientId)
  const [d, setD] = useState<Draft>(() => draftOf(supplement, preset))
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))

  const amount = d.amount.trim() === '' ? null : Number(d.amount.replace(',', '.'))
  const amountOk = amount === null || (Number.isFinite(amount) && amount > 0)
  const valid =
    d.name.trim().length > 0 && amountOk && d.times.every((x) => /^\d{2}:\d{2}$/.test(x))
  const weekdayShort = (iso: number) =>
    new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : 'en-US', { weekday: 'narrow' }).format(
      new Date(2026, 2, 1 + iso), // 2026-03-02 is a Monday
    )

  async function submit() {
    if (!valid) return
    try {
      await save.mutateAsync({
        ...(supplement ? { id: supplement.id } : {}),
        patient_id: patientId,
        name: d.name.trim(),
        kind: d.kind,
        amount,
        unit: d.unit,
        times: [...new Set(d.times)].toSorted(),
        weekdays: d.weekdays.toSorted(),
        active: d.active,
        notes: d.notes.trim() || null,
      })
      toast(t('supplements.saved', { name: d.name.trim() }), 'success')
      onClose()
    } catch {
      toast(t('common.error'), 'error')
    }
  }

  async function del() {
    if (!supplement) return
    try {
      await remove.mutateAsync(supplement.id)
      toast(t('supplements.deleted', { name: supplement.name }), 'info')
      onClose()
    } catch {
      toast(t('common.error'), 'error')
    }
  }

  return (
    <Sheet
      open
      tall
      onClose={onClose}
      title={supplement ? t('supplements.edit') : t('supplements.add')}
      footer={
        <Button block size="lg" loading={save.isPending} disabled={!valid} onClick={submit}>
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 py-1">
        <Field label={t('supplements.name')}>
          {(id) => (
            <Input
              id={id}
              value={d.name}
              maxLength={80}
              placeholder={t('supplements.namePlaceholder')}
              onChange={(e) => set({ name: e.target.value })}
            />
          )}
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-ink-2">{t('supplements.type')}</span>
          <ChoicePills
            label={t('supplements.type')}
            value={d.kind}
            // A new kind suggests its usual unit until an amount has been typed.
            onChange={(kind) => set(d.amount.trim() ? { kind } : { kind, unit: KIND_UNIT[kind] })}
            options={SUPPLEMENT_KINDS.map((k) => ({ value: k, label: t(`supplements.kind.${k}`) }))}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Field
            label={`${t('supplements.amount')} · ${t('common.optional')}`}
            error={amountOk ? undefined : t('errors.positive')}
          >
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                className="max-w-[180px]"
                value={d.amount}
                invalid={!amountOk}
                onChange={(e) => set({ amount: e.target.value })}
              />
            )}
          </Field>
          <ChoicePills
            label={t('supplements.unit')}
            value={d.unit}
            onChange={(unit) => set({ unit })}
            options={SUPPLEMENT_UNITS.map((u) => ({
              value: u,
              label: t(`supplements.unitShort.${u}`),
            }))}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink-2">{t('supplements.times')}</span>
          <div className="flex flex-wrap items-center gap-2">
            {d.times.map((tm, i) => (
              <div
                // The value changes while it is edited, so the position is the identity.
                // oxlint-disable-next-line react/no-array-index-key
                key={i}
                className="flex min-h-11 items-center gap-1 rounded-full border border-line-strong bg-panel-2 pl-3 pr-1"
              >
                <Clock aria-hidden className="size-3.5 text-muted" />
                <input
                  type="time"
                  aria-label={t('supplements.time')}
                  value={tm}
                  onChange={(e) =>
                    set({ times: d.times.map((x, j) => (j === i ? e.target.value : x)) })
                  }
                  className="readout h-11 w-[74px] bg-transparent text-[14px] font-semibold outline-none"
                />
                {d.times.length > 1 && (
                  <button
                    type="button"
                    aria-label={t('common.delete')}
                    onClick={() => set({ times: d.times.filter((_, j) => j !== i) })}
                    className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-danger"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
            ))}
            {d.times.length < MAX_TIMES && (
              <button
                type="button"
                onClick={() => set({ times: [...d.times, '21:00'] })}
                className="flex min-h-11 items-center gap-1 px-2 text-[13.5px] font-semibold text-signal"
              >
                <Plus aria-hidden className="size-4" /> {t('supplements.addTime')}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink-2">{t('supplements.days')}</span>
          <div
            role="group"
            aria-label={t('supplements.days')}
            className="grid grid-cols-4 gap-1.5 min-[370px]:grid-cols-7 min-[370px]:gap-[3px]"
          >
            {WEEK.map((iso) => {
              const on = d.weekdays.includes(iso)
              return (
                <button
                  key={iso}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set({
                      weekdays: on ? d.weekdays.filter((x) => x !== iso) : [...d.weekdays, iso],
                    })
                  }
                  className={clsx(
                    'h-11 rounded-full text-[14px] transition-colors',
                    on
                      ? 'bg-signal-soft font-semibold text-signal shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--signal)_40%,transparent)]'
                      : 'bg-panel-2 font-medium text-muted',
                  )}
                >
                  {weekdayShort(iso)}
                </button>
              )
            })}
          </div>
          <p className="text-[12.5px] text-muted">
            {d.weekdays.length === 0 ? t('supplements.everyDay') : t('supplements.someDays')}
          </p>
        </div>

        <Field label={`${t('common.notes')} · ${t('common.optional')}`}>
          {(id) => (
            <Textarea
              id={id}
              rows={2}
              value={d.notes}
              placeholder={t('supplements.notesPlaceholder')}
              onChange={(e) => set({ notes: e.target.value })}
            />
          )}
        </Field>

        {supplement && (
          <>
            <ToggleRow
              checked={d.active}
              onChange={(active) => set({ active })}
              label={t('supplements.active')}
              hint={t('supplements.activeHint')}
            />
            <Button
              variant="ghost"
              loading={remove.isPending}
              onClick={del}
              className="text-danger"
            >
              {t('supplements.delete')}
            </Button>
          </>
        )}
      </div>
    </Sheet>
  )
}
