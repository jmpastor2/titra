import { clsx } from 'clsx'
import { format, isSameDay, isValid, parse, startOfDay } from 'date-fns'
import { Check, Pill, Syringe } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { usePatientScope } from '@/app/scope'
import { Meter } from '@/components/kpi/Meter'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { EmptyState, SectionTitle, Skeleton, SubstanceDot } from '@/components/ui/primitives'
import { compoundById, compoundName } from '@/content/compounds'
import { compoundColor } from '@/content/substanceColor'
import type { InventoryRow } from '@/data/database.types'
import type { SupplementTake } from '@/domain/supplements/schedule'
import { LogDoseSheet } from '@/features/doses/LogDoseSheet'
import { unitsToDraw } from '@/features/today/draw'
import { fmtDate, fmtDoseList, fmtNumber, toTimeInputValue as hhmm } from '@/lib/format'
import { useLocale } from '@/lib/useLocale'
import { useNow } from '@/lib/useNow'
import { byPart, type DayEntry, type EntryStatus } from './dayEntries'
import { DayStrip } from './DayStrip'
import { supplementAmount } from './supplementText'
import { useDay } from './useDay'

const PARAM = 'd'
const KEY_FORMAT = 'yyyy-MM-dd'

/** The day in the address (?d=2026-11-22), so a planned day can be shared or reopened. */
function useDayParam(today: Date): [Date, (d: Date) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get(PARAM)
  const parsed = raw ? parse(raw, KEY_FORMAT, today) : null
  const day = parsed && isValid(parsed) ? startOfDay(parsed) : startOfDay(today)
  const setDay = (d: Date) =>
    setParams(
      (p) => {
        if (isSameDay(d, today)) p.delete(PARAM)
        else p.set(PARAM, format(d, KEY_FORMAT))
        return p
      },
      { replace: true },
    )
  return [day, setDay]
}

/**
 * Mi día: every take of a day in one list — protocols and supplements — split by part of the
 * day, with what is done, what is left and what was missed. Any day of the week is a tap away,
 * so tomorrow can be planned and yesterday reviewed. A planned dose opens the log sheet for
 * that very administration; a supplement is a tick.
 */
export function DayPage() {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const { readOnly } = usePatientScope()
  const now = useNow()
  const [day, setDay] = useDayParam(now)
  const data = useDay(day, now)
  const [logging, setLogging] = useState<{ protocolId: string; plannedAt: Date } | null>(null)
  const groups = useMemo(() => byPart(data.entries, day), [data.entries, day])

  const isToday = isSameDay(day, now)
  const future = startOfDay(day) > startOfDay(now)
  const { taken, total, left, missed } = data.summary

  return (
    <div className="pb-6">
      <PageHeader
        eyebrow={isToday ? t('day.today') : fmtDate(day, locale, 'EEEE')}
        title={t('day.title')}
        subtitle={fmtDate(day, locale, "d 'de' MMMM")}
        large
        back="/"
        action={
          !isToday && (
            <Button size="sm" variant="soft" onClick={() => setDay(now)}>
              {t('day.backToToday')}
            </Button>
          )
        }
      />

      <DayStrip day={day} today={now} summaryOf={data.summaryOf} onPick={setDay} />

      {data.pending ? (
        <div className="mt-4 flex flex-col gap-3" aria-busy>
          <Skeleton className="h-[120px] w-full rounded-card" />
          <Skeleton className="h-[260px] w-full rounded-card" />
        </div>
      ) : total === 0 ? (
        <Card className="mt-4">
          <EmptyState
            icon={<Pill className="size-7" />}
            title={t(data.hasProtocols || data.hasSupplements ? 'day.emptyDay' : 'day.empty')}
            description={t(
              data.hasProtocols || data.hasSupplements ? 'day.emptyDayHint' : 'day.emptyHint',
            )}
            action={
              !readOnly && (
                <Link to="/supplements" className="tap-link text-[14px] font-semibold text-signal">
                  {t('day.manageSupplements')}
                </Link>
              )
            }
          />
        </Card>
      ) : (
        <>
          <Card className="mt-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <span className="spec">
                  {future ? t('day.planned') : isToday ? t('day.soFar') : t('day.done')}
                </span>
                <div className="readout mt-1 text-[40px] font-semibold leading-none">
                  {future ? total : taken}
                  {!future && (
                    <span className="ml-1 font-sans text-[18px] font-medium text-muted">
                      / {total}
                    </span>
                  )}
                </div>
              </div>
              <p className="pb-1 text-right text-[13px] leading-snug text-ink-2">
                {future
                  ? t('day.takesPlanned', { count: total })
                  : left > 0
                    ? t('day.left', { count: left })
                    : missed > 0
                      ? t('day.missed', { count: missed })
                      : t('day.allDone')}
              </p>
            </div>
            {!future && (
              <Meter
                className="mt-3"
                value={taken}
                max={Math.max(1, total)}
                color={missed > 0 && left === 0 ? 'var(--warn)' : 'var(--signal)'}
              />
            )}
          </Card>

          {groups.map((g) => (
            <section key={g.part} className="mt-4" aria-label={t(`day.part.${g.part}`)}>
              <SectionTitle>{t(`day.part.${g.part}`)}</SectionTitle>
              <ul className="card divide-y divide-line">
                {g.entries.map((e) => (
                  <EntryRow
                    key={e.key}
                    entry={e}
                    vials={data.vials}
                    readOnly={readOnly}
                    future={future}
                    onLog={() =>
                      e.kind === 'dose' &&
                      setLogging({ protocolId: e.item.protocol.id, plannedAt: e.item.at })
                    }
                    onToggle={(marked) => e.kind === 'supplement' && data.toggle(e.take, marked)}
                  />
                ))}
              </ul>
            </section>
          ))}

          {!readOnly && (
            <div className="mt-4 flex justify-center">
              <Link to="/supplements" className="tap-link text-[13.5px] font-semibold text-signal">
                {data.hasSupplements ? t('day.manageSupplements') : t('day.addSupplements')}
              </Link>
            </div>
          )}
        </>
      )}

      <LogDoseSheet
        key={logging ? `${logging.protocolId}:${logging.plannedAt.getTime()}` : 'closed'}
        open={logging !== null}
        onClose={() => setLogging(null)}
        protocolId={logging?.protocolId}
        plannedAt={logging?.plannedAt}
      />
    </div>
  )
}

const STATUS_TONE: Record<EntryStatus, string> = {
  taken: 'text-signal',
  due: 'text-warn',
  upcoming: 'text-muted',
  missed: 'text-danger',
}

/** One take: its time, what it is and how much, and its state or its action on the right. */
function EntryRow({
  entry,
  vials,
  readOnly,
  future,
  onLog,
  onToggle,
}: {
  entry: DayEntry
  vials: readonly InventoryRow[]
  readOnly: boolean
  future: boolean
  onLog: () => void
  onToggle: (marked: boolean) => void
}) {
  const { t } = useTranslation()
  const taken = entry.status === 'taken'
  const when = taken && entry.kind === 'dose' && entry.item.takenAt ? entry.item.takenAt : entry.at

  return (
    <li className="flex min-h-[64px] items-center gap-3 px-4 py-3">
      <span className="w-12 shrink-0">
        <span className="readout block text-[15px] font-semibold leading-none">{hhmm(when)}</span>
        <span className={clsx('mt-1 block text-[11.5px] font-medium', STATUS_TONE[entry.status])}>
          {t(`day.status.${entry.status}`)}
        </span>
      </span>
      {entry.kind === 'dose' ? (
        <DoseText entry={entry} vials={vials} />
      ) : (
        <SupplementText take={entry.take} />
      )}
      {!readOnly &&
        (entry.kind === 'supplement' ? (
          <TakeCheck
            checked={taken}
            disabled={future}
            label={t(taken ? 'day.unmarkAria' : 'day.markAria', {
              name: entry.take.supplement.name,
            })}
            onChange={onToggle}
          />
        ) : taken ? (
          <span className="grid size-11 shrink-0 place-items-center text-signal" aria-hidden>
            <Check className="size-5" />
          </span>
        ) : (
          !future && (
            <button
              type="button"
              onClick={onLog}
              aria-label={t('day.logAria', { name: entry.item.protocol.name })}
              className={clsx(
                'grid size-11 shrink-0 place-items-center rounded-full outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-signal/60',
                entry.status === 'upcoming' ? 'bg-panel-2 text-ink-2' : 'bg-ink text-canvas',
              )}
            >
              <Syringe className="size-[18px]" aria-hidden />
            </button>
          )
        ))}
    </li>
  )
}

function DoseText({
  entry,
  vials,
}: {
  entry: Extract<DayEntry, { kind: 'dose' }>
  vials: readonly InventoryRow[]
}) {
  const { locale } = useLocale()
  const { item } = entry
  const units = unitsToDraw(item.doses, vials)
  const list = fmtDoseList(
    item.doses.map((d) => ({
      valueMg: d.doseMg,
      unit: compoundById(d.compoundId)?.defaultUnit ?? 'mg',
    })),
    locale,
  )
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2">
        <span className="flex shrink-0 gap-1" aria-hidden>
          {item.doses.map((d) => (
            <SubstanceDot key={d.compoundId} color={compoundColor(d.compoundId)} />
          ))}
        </span>
        <span className="min-w-0 break-words text-[15px] font-semibold leading-snug">
          {item.protocol.name || item.doses.map((d) => compoundName(d.compoundId)).join(' + ')}
        </span>
      </span>
      <span className="readout mt-0.5 block text-[12.5px] text-muted">
        {units !== null ? `${fmtNumber(units, locale, 1)} U · ${list}` : list}
      </span>
    </span>
  )
}

function SupplementText({ take }: { take: SupplementTake }) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const s = take.supplement
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2">
        <Pill className="size-3.5 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 break-words text-[15px] font-semibold leading-snug">{s.name}</span>
      </span>
      <span className="readout mt-0.5 block text-[12.5px] text-muted">
        {[
          supplementAmount(s, locale),
          take.extra ? t('day.extra') : t(`supplements.kind.${s.kind}`),
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </span>
  )
}

/** A round tick in a 44 px target: the whole gesture for a supplement. */
function TakeCheck({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean
  disabled: boolean
  label: string
  onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group grid size-11 shrink-0 place-items-center outline-none disabled:opacity-35"
    >
      <span
        className={clsx(
          'grid size-7 place-items-center rounded-full border-2 transition group-focus-visible:ring-2 group-focus-visible:ring-signal/60 group-active:scale-90',
          checked ? 'border-signal bg-signal text-canvas' : 'border-line-strong',
        )}
      >
        {checked && <Check className="size-4" strokeWidth={3} aria-hidden />}
      </span>
    </button>
  )
}
