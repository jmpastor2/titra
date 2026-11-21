import { isSameDay } from 'date-fns'
import { useCallback, useMemo } from 'react'
import { usePatientScope } from '@/app/scope'
import type { SupplementLogRow, SupplementRow } from '@/data/database.types'
import {
  useDoses,
  useInventory,
  useLogSupplement,
  useProtocols,
  useSupplementLogs,
  useSupplements,
  useUnlogSupplement,
} from '@/data/hooks'
import type { SupplementTake } from '@/domain/supplements/schedule'
import { dayEntries, summarize, type DaySummary } from './dayEntries'

const NO_SUPPLEMENTS: SupplementRow[] = []
const NO_LOGS: SupplementLogRow[] = []

/**
 * Everything Mi día shows for `day`, judged against `now`, plus a summary for any other day
 * (the week strip) and the toggle that marks a supplement take.
 */
export function useDay(day: Date, now: Date) {
  const { patientId } = usePatientScope()
  const protocols = useProtocols(patientId)
  const doses = useDoses(patientId, 120)
  const supplements = useSupplements(patientId)
  const logs = useSupplementLogs(patientId, 120)
  const inventory = useInventory(patientId)
  const log = useLogSupplement(patientId)
  const unlog = useUnlogSupplement(patientId)

  const source = useMemo(
    () => ({
      protocols: protocols.data ?? [],
      doses: doses.data ?? [],
      supplements: supplements.data ?? NO_SUPPLEMENTS,
      logs: logs.data ?? NO_LOGS,
    }),
    [protocols.data, doses.data, supplements.data, logs.data],
  )
  const entries = useMemo(() => dayEntries({ ...source, day, now }), [source, day, now])
  const summary = useMemo(() => summarize(entries), [entries])
  const summaryOf = useCallback(
    (d: Date): DaySummary => summarize(dayEntries({ ...source, day: d, now })),
    [source, now],
  )

  /** Mark or unmark a take. A take marked today is stamped now; on an earlier day, at its time. */
  const toggle = useCallback(
    (take: SupplementTake, marked: boolean) => {
      if (!marked) {
        if (take.log) unlog.mutate([take.log.id])
        return
      }
      const takenAt = isSameDay(take.at, now) ? now : take.at
      log.mutate([
        {
          patient_id: patientId,
          supplement_id: take.supplement.id,
          planned_at: take.extra ? null : take.at.toISOString(),
          taken_at: takenAt.toISOString(),
        },
      ])
    },
    [log, unlog, now, patientId],
  )

  return {
    entries,
    summary,
    summaryOf,
    toggle,
    vials: inventory.data ?? [],
    hasSupplements: source.supplements.some((s) => s.active),
    hasProtocols: source.protocols.some((p) => p.status === 'active'),
    pending: protocols.isPending || doses.isPending || supplements.isPending || logs.isPending,
    saving: log.isPending || unlog.isPending,
  }
}
