import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { usePatientScope } from '@/app/scope'
import { useToast } from '@/components/ui/Toast'
import {
  useAddDose,
  useAlertDismissals,
  useDeleteDoses,
  useDismissAlert,
  useDoses,
  useProtocols,
  useRestoreAlert,
  useSetProtocolStatus,
} from '@/data/hooks'
import { useSession } from '@/features/auth/SessionProvider'
import { useUndoOffer } from '@/features/protocols/useUndoOffer'
import { doseGaps, rowsForGap, type DoseGap } from './gap'

const NONE: DoseGap[] = []

/** The gaps to ask about and the three answers, each one undoable from its toast. */
export function useDoseGaps(now: Date) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const undo = useUndoOffer()
  const { patientId, readOnly } = usePatientScope()
  const { user } = useSession()
  const uid = user?.id ?? ''
  const protocols = useProtocols(patientId)
  const doses = useDoses(patientId, 365)
  const dismissals = useAlertDismissals(readOnly ? undefined : uid)
  const setStatus = useSetProtocolStatus(patientId)
  const addDose = useAddDose(patientId)
  const deleteDoses = useDeleteDoses(patientId)
  const dismiss = useDismissAlert(uid)
  const restore = useRestoreAlert(uid)

  // Until the answers given are known nothing is asked: an answered question must not flash up.
  const ready = !readOnly && Boolean(protocols.data && doses.data && dismissals.data)
  const gaps = useMemo(
    () =>
      ready
        ? doseGaps(
            protocols.data!,
            doses.data!,
            now,
            new Set(dismissals.data!.map((d) => d.alert_key)),
          )
        : NONE,
    [ready, protocols.data, doses.data, dismissals.data, now],
  )

  const answer = async (write: () => Promise<{ message: string; onUndo: () => Promise<void> }>) => {
    try {
      undo.show(await write())
    } catch {
      toast(t('common.error'), 'error')
    }
  }
  const setAll = async (picked: readonly DoseGap[], status: 'active' | 'paused') => {
    await Promise.all(picked.map((g) => setStatus.mutateAsync({ id: g.protocol.id, status })))
  }

  return {
    gaps,
    busy: setStatus.isPending || addDose.isPending || dismiss.isPending,
    /** "Lo dejé": the plans go on hold, so they stop reminding and counting misses. */
    stopped: (picked: readonly DoseGap[]) =>
      answer(async () => {
        await setAll(picked, 'paused')
        return {
          message: t('gap.stoppedDone', { count: picked.length }),
          onUndo: () => setAll(picked, 'active'),
        }
      }),
    /** "Sí, las tomé": written down at their planned times. */
    took: (picked: readonly DoseGap[]) =>
      answer(async () => {
        const rows = await addDose.mutateAsync(picked.flatMap((g) => rowsForGap(g, patientId)))
        return {
          message: t('gap.tookDone', { count: picked.reduce((n, g) => n + g.missed.length, 0) }),
          onUndo: async () => {
            await deleteDoses.mutateAsync(rows.map((r) => r.id))
          },
        }
      }),
    /** "No las tomé, sigo": the misses stay as they are and the question goes away. */
    skipped: (picked: readonly DoseGap[]) =>
      answer(async () => {
        const keys = picked.map((g) => g.key)
        await dismiss.mutateAsync(keys)
        return {
          message: t('gap.skippedDone'),
          onUndo: async () => {
            await restore.mutateAsync(keys)
          },
        }
      }),
  }
}
