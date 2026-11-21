/**
 * Data access layer: typed Supabase queries wrapped in TanStack Query.
 * Every hook takes an explicit patientId so the same components serve the
 * patient's own view and the clinician's read-only view.
 */
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { useMemo } from 'react'
import { subDays } from 'date-fns'
import { requireSupabase } from '@/lib/supabase'
import type {
  AlertDismissalRow,
  CareLinkRow,
  ClinicalNoteRow,
  CompoundNoteRow,
  Database,
  DoseRow,
  InventoryRow,
  LabResultRow,
  MeasurementKind,
  MeasurementRow,
  ProfileRow,
  ProtocolRow,
  ProtocolStatus,
  SavedProtocolRow,
  SupplementLogRow,
  SupplementRow,
  SupplierRow,
  SymptomRow,
} from './database.types'

type Tables = Database['public']['Tables']
type Insert<T extends keyof Tables> = Tables[T]['Insert']
type Update<T extends keyof Tables> = Tables[T]['Update']

export const qk = {
  profile: (id: string) => ['profile', id] as const,
  profiles: (ids: string[]) => ['profiles', ...ids] as const,
  protocols: (pid: string) => ['protocols', pid] as const,
  doses: (pid: string, window: number) => ['doses', pid, window] as const,
  symptoms: (pid: string, window: number) => ['symptoms', pid, window] as const,
  measurements: (pid: string, window: number) => ['measurements', pid, window] as const,
  labs: (pid: string) => ['labs', pid] as const,
  inventory: (pid: string) => ['inventory', pid] as const,
  careLinks: (uid: string) => ['care_links', uid] as const,
  clinicalNotes: (pid: string) => ['clinical_notes', pid] as const,
  compoundNotes: (cid: string) => ['compound_notes', cid] as const,
  clinicBundle: (uid: string) => ['clinic_bundle', uid] as const,
  savedProtocols: (uid: string) => ['saved_protocols', uid] as const,
  alertDismissals: (uid: string) => ['alert_dismissals', uid] as const,
  suppliers: (pid: string) => ['suppliers', pid] as const,
  supplements: (pid: string) => ['supplements', pid] as const,
  supplementLogs: (pid: string, window: number) => ['supplement_logs', pid, window] as const,
}

/**
 * Keys of the writes that can be made offline. A write made without connection is paused and
 * persisted with the cache; after a reload it no longer has the hook's function, so the
 * function is registered per key (`registerMutationDefaults`) and the paused write resumes.
 */
export const mk = {
  addDose: ['add-dose'] as const,
  deleteDose: ['delete-dose'] as const,
  deleteDoses: ['delete-doses'] as const,
  addMeasurement: ['add-measurement'] as const,
  deleteMeasurement: ['delete-measurement'] as const,
  logSupplement: ['log-supplement'] as const,
  unlogSupplement: ['unlog-supplement'] as const,
}

/** Call once on the app's client, before paused writes are resumed. */
export function registerMutationDefaults(qc: QueryClient) {
  qc.setMutationDefaults(mk.addDose, { mutationFn: insertDoses })
  qc.setMutationDefaults(mk.deleteDose, { mutationFn: deleteDose })
  qc.setMutationDefaults(mk.deleteDoses, { mutationFn: deleteDoses })
  qc.setMutationDefaults(mk.addMeasurement, { mutationFn: insertMeasurements })
  qc.setMutationDefaults(mk.deleteMeasurement, { mutationFn: deleteMeasurement })
  qc.setMutationDefaults(mk.logSupplement, { mutationFn: insertSupplementLogs })
  qc.setMutationDefaults(mk.unlogSupplement, { mutationFn: deleteSupplementLogs })
}

/**
 * Screens ask for the last 60, 120, 180 or 365 days of the same table. Rather than one
 * request per window, every window up to this many days shares ONE request and cache
 * entry, and each screen slices what it needs. Longer asks (exports) get their own.
 */
const SHARED_WINDOW_DAYS = 400

/** The window actually fetched for a screen asking for `days`. */
const fetchedWindow = (days: number) => Math.max(days, SHARED_WINDOW_DAYS)

/** Keeps rows from the last `days`, judged on their timestamp column. */
function sliceWindow<R extends object>(column: string, days: number) {
  return (rows: R[]): R[] => {
    if (days >= fetchedWindow(days)) return rows
    const cutoff = subDays(new Date(), days).getTime()
    return rows.filter(
      (r) => new Date(String((r as Record<string, unknown>)[column])).getTime() >= cutoff,
    )
  }
}

/** A failed request that keeps the HTTP status and Postgres code, so retry rules can read them. */
export class ApiError extends Error {
  readonly status?: number
  readonly code?: string
  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type ErrorLike = { message: string; code?: string }

function apiError(error: ErrorLike, status?: number): ApiError {
  return new ApiError(error.message, status || undefined, error.code || undefined)
}

export function unwrap<T>(res: { data: T | null; error: ErrorLike | null; status?: number }): T {
  if (res.error) throw apiError(res.error, res.status)
  if (res.data === null) throw new ApiError('Empty response', res.status || undefined)
  return res.data
}

/** The API answers at most this many rows per request. */
const PAGE_SIZE = 1000
/** A safety stop: ten thousand rows of one table is far beyond a personal log. */
const MAX_PAGES = 10

/**
 * Every row of a query, however many there are: pages of `PAGE_SIZE` until one comes back
 * short. A short log (the usual case) costs a single request. `page` builds the query for a
 * row range, ordered so the pages do not overlap.
 */
async function allPages<R>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: R[] | null; error: { message: string } | null }>,
): Promise<R[]> {
  const rows: R[] = []
  for (let n = 0; n < MAX_PAGES; n++) {
    // Each page needs the one before it to know whether there is another.
    // oxlint-disable-next-line no-await-in-loop
    const chunk = unwrap(await page(n * PAGE_SIZE, (n + 1) * PAGE_SIZE - 1))
    rows.push(...chunk)
    if (chunk.length < PAGE_SIZE) break
  }
  return rows
}

/* ------------------------------ Profile ------------------------------ */

export function useProfile(userId: string | undefined) {
  return useQuery({
    queryKey: qk.profile(userId ?? ''),
    enabled: Boolean(userId),
    queryFn: async (): Promise<ProfileRow> => {
      const sb = requireSupabase()
      return unwrap(await sb.from('profiles').select('*').eq('id', userId!).single())
    },
  })
}

export function useUpdateProfile(userId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Update<'profiles'>) => {
      const sb = requireSupabase()
      return unwrap(await sb.from('profiles').update(patch).eq('id', userId).select('*').single())
    },
    onSuccess: (row) => qc.setQueryData(qk.profile(userId), row),
  })
}

/* ------------------------------ Protocols ------------------------------ */

export const protocolsOptions = (patientId: string) =>
  queryOptions({
    queryKey: qk.protocols(patientId),
    queryFn: async (): Promise<ProtocolRow[]> => {
      const sb = requireSupabase()
      return unwrap(
        await sb
          .from('protocols')
          .select('*')
          .eq('patient_id', patientId)
          .order('created_at', { ascending: false }),
      )
    },
  })

export function useProtocols(patientId: string | undefined) {
  return useQuery({ ...protocolsOptions(patientId ?? ''), enabled: Boolean(patientId) })
}

export function useSaveProtocol(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'protocols'> & { id?: string }) => {
      const sb = requireSupabase()
      if (input.id) {
        const { id, ...patch } = input
        return unwrap(await sb.from('protocols').update(patch).eq('id', id).select('*').single())
      }
      return unwrap(await sb.from('protocols').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.protocols(patientId) }),
  })
}

export function useSetProtocolStatus(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ProtocolStatus }) => {
      const sb = requireSupabase()
      return unwrap(await sb.from('protocols').update({ status }).eq('id', id).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.protocols(patientId) }),
  })
}

/* ------------------------------ Doses ------------------------------ */

export const dosesOptions = (patientId: string, days: number) =>
  queryOptions({
    queryKey: qk.doses(patientId, fetchedWindow(days)),
    queryFn: (): Promise<DoseRow[]> => {
      const sb = requireSupabase()
      const since = subDays(new Date(), fetchedWindow(days)).toISOString()
      return allPages((from, to) =>
        sb
          .from('doses')
          .select('*')
          .eq('patient_id', patientId)
          .gte('administered_at', since)
          .order('administered_at', { ascending: false })
          .order('id')
          .range(from, to),
      )
    },
    select: (rows: DoseRow[]) => sliceWindow<DoseRow>('administered_at', days)(rows),
  })

export function useDoses(patientId: string | undefined, days = 365) {
  const options = useMemo(() => dosesOptions(patientId ?? '', days), [patientId, days])
  return useQuery({ ...options, enabled: Boolean(patientId) })
}

/**
 * Log one administration. A stack (several compounds in one syringe) is several rows
 * written in a single request, tied together by `batch_id`.
 */
async function insertDoses(input: Insert<'doses'> | Insert<'doses'>[]) {
  const sb = requireSupabase()
  const rows = Array.isArray(input) ? input : [input]
  if (rows.length > 1) {
    const batchId = crypto.randomUUID()
    rows.forEach((r) => (r.batch_id ??= batchId))
  }
  return unwrap(await sb.from('doses').insert(rows).select('*'))
}

async function deleteDose(id: string) {
  const sb = requireSupabase()
  const { error, status } = await sb.from('doses').delete().eq('id', id)
  if (error) throw apiError(error, status)
}

async function deleteDoses(ids: string[]) {
  const sb = requireSupabase()
  const { error, status } = await sb.from('doses').delete().in('id', ids)
  if (error) throw apiError(error, status)
}

export function useAddDose(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: mk.addDose,
    mutationFn: insertDoses,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['doses', patientId] })
      void qc.invalidateQueries({ queryKey: qk.inventory(patientId) })
    },
  })
}

export function useDeleteDose(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: mk.deleteDose,
    mutationFn: deleteDose,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['doses', patientId] })
      // Deleting a dose gives its amount back to the vial (migration 3 trigger).
      void qc.invalidateQueries({ queryKey: qk.inventory(patientId) })
    },
  })
}

/**
 * Edit one or several dose rows in one go (a stack or blend is one row per compound).
 * Changing the amount or the vial gives the old amount back to its vial and takes the
 * new one (migration 5 trigger), so stock stays right.
 */
export function useUpdateDoses(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (updates: { id: string; patch: Update<'doses'> }[]) => {
      const sb = requireSupabase()
      return Promise.all(
        updates.map(async (u) =>
          unwrap(await sb.from('doses').update(u.patch).eq('id', u.id).select('*').single()),
        ),
      )
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['doses', patientId] })
      void qc.invalidateQueries({ queryKey: qk.inventory(patientId) })
    },
  })
}

/** Remove every row of one administration (all compounds of a stack or blend). */
export function useDeleteDoses(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: mk.deleteDoses,
    mutationFn: deleteDoses,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['doses', patientId] })
      void qc.invalidateQueries({ queryKey: qk.inventory(patientId) })
    },
  })
}

/* ------------------------------ Symptoms ------------------------------ */

export const symptomsOptions = (patientId: string, days: number) =>
  queryOptions({
    queryKey: qk.symptoms(patientId, fetchedWindow(days)),
    queryFn: (): Promise<SymptomRow[]> => {
      const sb = requireSupabase()
      const since = subDays(new Date(), fetchedWindow(days)).toISOString()
      return allPages((from, to) =>
        sb
          .from('symptoms')
          .select('*')
          .eq('patient_id', patientId)
          .gte('occurred_at', since)
          .order('occurred_at', { ascending: false })
          .order('id')
          .range(from, to),
      )
    },
    select: (rows: SymptomRow[]) => sliceWindow<SymptomRow>('occurred_at', days)(rows),
  })

export function useSymptoms(patientId: string | undefined, days = 180) {
  const options = useMemo(() => symptomsOptions(patientId ?? '', days), [patientId, days])
  return useQuery({ ...options, enabled: Boolean(patientId) })
}

export function useAddSymptom(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'symptoms'>) => {
      const sb = requireSupabase()
      return unwrap(await sb.from('symptoms').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['symptoms', patientId] }),
  })
}

export function useDeleteSymptom(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = requireSupabase()
      const { error, status } = await sb.from('symptoms').delete().eq('id', id)
      if (error) throw apiError(error, status)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['symptoms', patientId] }),
  })
}

/* ------------------------------ Measurements ------------------------------ */

/** One row per tap or meal: they would crowd out the readings that matter from a year of rows. */
/** Kinds the shared measurement window leaves out unless asked (see measurementsOptions). */
export const WINDOW_COUNTER_KINDS = ['hydration_ml', 'protein_g'] as const

/**
 * Measurements for the last `days`. Water and protein, which are logged many times a day, are
 * left out unless `counters` is set (the export wants every row); the home panel reads them
 * in its own small query.
 */
export const measurementsOptions = (patientId: string, days: number, counters = false) =>
  queryOptions({
    queryKey: counters
      ? ([...qk.measurements(patientId, fetchedWindow(days)), 'counters'] as const)
      : qk.measurements(patientId, fetchedWindow(days)),
    queryFn: (): Promise<MeasurementRow[]> => {
      const sb = requireSupabase()
      const since = subDays(new Date(), fetchedWindow(days)).toISOString()
      return allPages((from, to) => {
        const query = sb
          .from('measurements')
          .select('*')
          .eq('patient_id', patientId)
          .gte('measured_at', since)
        return (counters ? query : query.not('kind', 'in', `(${WINDOW_COUNTER_KINDS.join(',')})`))
          .order('measured_at', { ascending: false })
          .order('id')
          .range(from, to)
      })
    },
    select: (rows: MeasurementRow[]) => sliceWindow<MeasurementRow>('measured_at', days)(rows),
  })

export function useMeasurements(patientId: string | undefined, days = 365, counters = false) {
  const options = useMemo(
    () => measurementsOptions(patientId ?? '', days, counters),
    [patientId, days, counters],
  )
  return useQuery({ ...options, enabled: Boolean(patientId) })
}

async function insertMeasurements(input: Insert<'measurements'> | Insert<'measurements'>[]) {
  const sb = requireSupabase()
  const rows = Array.isArray(input) ? input : [input]
  return unwrap(await sb.from('measurements').insert(rows).select('*'))
}

async function deleteMeasurement(id: string) {
  const sb = requireSupabase()
  const { error, status } = await sb.from('measurements').delete().eq('id', id)
  if (error) throw apiError(error, status)
}

export function useAddMeasurement(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: mk.addMeasurement,
    mutationFn: insertMeasurements,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['measurements', patientId] }),
  })
}

export function useDeleteMeasurement(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: mk.deleteMeasurement,
    mutationFn: deleteMeasurement,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['measurements', patientId] }),
  })
}

export function latestOfKind(rows: MeasurementRow[] | undefined, kind: MeasurementKind) {
  return rows?.find((r) => r.kind === kind)
}

/* ------------------------------ Labs ------------------------------ */

export function useLabs(patientId: string | undefined) {
  return useQuery({
    queryKey: qk.labs(patientId ?? ''),
    enabled: Boolean(patientId),
    queryFn: async (): Promise<LabResultRow[]> => {
      const sb = requireSupabase()
      return unwrap(
        await sb
          .from('lab_results')
          .select('*')
          .eq('patient_id', patientId!)
          .order('drawn_at', { ascending: false }),
      )
    },
  })
}

export function useAddLab(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'lab_results'>) => {
      const sb = requireSupabase()
      return unwrap(await sb.from('lab_results').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.labs(patientId) }),
  })
}

export function useDeleteLab(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = requireSupabase()
      const { error, status } = await sb.from('lab_results').delete().eq('id', id)
      if (error) throw apiError(error, status)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.labs(patientId) }),
  })
}

/* ------------------------------ Inventory ------------------------------ */

export const inventoryOptions = (patientId: string, includeArchived = false) =>
  queryOptions({
    queryKey: [...qk.inventory(patientId), includeArchived] as const,
    queryFn: async (): Promise<InventoryRow[]> => {
      const sb = requireSupabase()
      let q = sb.from('inventory').select('*').eq('patient_id', patientId)
      if (!includeArchived) q = q.eq('archived', false)
      return unwrap(await q.order('created_at', { ascending: false }))
    },
  })

export function useInventory(patientId: string | undefined, includeArchived = false) {
  return useQuery({
    ...inventoryOptions(patientId ?? '', includeArchived),
    enabled: Boolean(patientId),
  })
}

/** Change some fields of a vial without rewriting the rest (e.g. reconstitute it). */
export function useUpdateInventory(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Update<'inventory'> }) => {
      const sb = requireSupabase()
      return unwrap(await sb.from('inventory').update(patch).eq('id', id).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.inventory(patientId) }),
  })
}

export function useSaveInventory(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'inventory'> & { id?: string }) => {
      const sb = requireSupabase()
      if (input.id) {
        const { id, ...patch } = input
        return unwrap(await sb.from('inventory').update(patch).eq('id', id).select('*').single())
      }
      return unwrap(await sb.from('inventory').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.inventory(patientId) }),
  })
}

export function useArchiveInventory(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const sb = requireSupabase()
      return unwrap(
        await sb.from('inventory').update({ archived }).eq('id', id).select('*').single(),
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.inventory(patientId) }),
  })
}

/* ------------------------------ Suppliers ------------------------------ */

/** The places the person buys from, favourite first. */
export const suppliersOptions = (patientId: string) =>
  queryOptions({
    queryKey: qk.suppliers(patientId),
    queryFn: async (): Promise<SupplierRow[]> => {
      const sb = requireSupabase()
      return unwrap(
        await sb
          .from('suppliers')
          .select('*')
          .eq('patient_id', patientId)
          .order('favorite', { ascending: false })
          .order('name'),
      )
    },
  })

export function useSuppliers(patientId: string | undefined) {
  return useQuery({ ...suppliersOptions(patientId ?? ''), enabled: Boolean(patientId) })
}

export function useSaveSupplier(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'suppliers'> & { id?: string }) => {
      const sb = requireSupabase()
      if (input.id) {
        const { id, ...patch } = input
        return unwrap(await sb.from('suppliers').update(patch).eq('id', id).select('*').single())
      }
      return unwrap(await sb.from('suppliers').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.suppliers(patientId) }),
  })
}

/**
 * Make one supplier the favourite (or none, with `id` null). The database allows one per
 * person, so the current one is cleared first.
 */
export function useSetFavoriteSupplier(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string | null) => {
      const sb = requireSupabase()
      const cleared = await sb
        .from('suppliers')
        .update({ favorite: false })
        .eq('patient_id', patientId)
        .eq('favorite', true)
      if (cleared.error) throw apiError(cleared.error, cleared.status)
      if (id) unwrap(await sb.from('suppliers').update({ favorite: true }).eq('id', id).select('*'))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.suppliers(patientId) }),
  })
}

export function useDeleteSupplier(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = requireSupabase()
      const { error, status } = await sb.from('suppliers').delete().eq('id', id)
      if (error) throw apiError(error, status)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.suppliers(patientId) })
      // Its vials stay, without a supplier (on delete set null).
      void qc.invalidateQueries({ queryKey: qk.inventory(patientId) })
    },
  })
}

/* ------------------------------ Supplements ------------------------------ */

export const supplementsOptions = (patientId: string) =>
  queryOptions({
    queryKey: qk.supplements(patientId),
    queryFn: async (): Promise<SupplementRow[]> => {
      const sb = requireSupabase()
      return unwrap(
        await sb
          .from('supplements')
          .select('*')
          .eq('patient_id', patientId)
          .order('active', { ascending: false })
          .order('name'),
      )
    },
  })

export function useSupplements(patientId: string | undefined) {
  return useQuery({ ...supplementsOptions(patientId ?? ''), enabled: Boolean(patientId) })
}

export function useSaveSupplement(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'supplements'> & { id?: string }) => {
      const sb = requireSupabase()
      if (input.id) {
        const { id, ...patch } = input
        return unwrap(await sb.from('supplements').update(patch).eq('id', id).select('*').single())
      }
      return unwrap(await sb.from('supplements').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.supplements(patientId) }),
  })
}

export function useDeleteSupplement(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = requireSupabase()
      const { error, status } = await sb.from('supplements').delete().eq('id', id)
      if (error) throw apiError(error, status)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.supplements(patientId) })
      void qc.invalidateQueries({ queryKey: ['supplement_logs', patientId] })
    },
  })
}

/** Takes marked in the last `days` (one shared window, like doses), newest first. */
export const supplementLogsOptions = (patientId: string, days: number) =>
  queryOptions({
    queryKey: qk.supplementLogs(patientId, fetchedWindow(days)),
    queryFn: (): Promise<SupplementLogRow[]> => {
      const sb = requireSupabase()
      const since = subDays(new Date(), fetchedWindow(days)).toISOString()
      return allPages((from, to) =>
        sb
          .from('supplement_logs')
          .select('*')
          .eq('patient_id', patientId)
          .gte('taken_at', since)
          .order('taken_at', { ascending: false })
          .order('id')
          .range(from, to),
      )
    },
    select: (rows: SupplementLogRow[]) => sliceWindow<SupplementLogRow>('taken_at', days)(rows),
  })

export function useSupplementLogs(patientId: string | undefined, days = 60) {
  const options = useMemo(() => supplementLogsOptions(patientId ?? '', days), [patientId, days])
  return useQuery({ ...options, enabled: Boolean(patientId) })
}

async function insertSupplementLogs(rows: Insert<'supplement_logs'>[]) {
  const sb = requireSupabase()
  return unwrap(await sb.from('supplement_logs').insert(rows).select('*'))
}

async function deleteSupplementLogs(ids: string[]) {
  const sb = requireSupabase()
  const { error, status } = await sb.from('supplement_logs').delete().in('id', ids)
  if (error) throw apiError(error, status)
}

/** Mark takes as done. Works offline: the write waits and is sent on reconnect. */
export function useLogSupplement(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: mk.logSupplement,
    mutationFn: insertSupplementLogs,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['supplement_logs', patientId] }),
  })
}

export function useUnlogSupplement(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: mk.unlogSupplement,
    mutationFn: deleteSupplementLogs,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['supplement_logs', patientId] }),
  })
}

/* ------------------------------ Care links ------------------------------ */

export interface CareLinkWithProfiles extends CareLinkRow {
  clinician: Pick<ProfileRow, 'id' | 'display_name' | 'role'> | null
  patient: Pick<ProfileRow, 'id' | 'display_name' | 'role'> | null
}

export function useCareLinks(userId: string | undefined) {
  return useQuery({
    queryKey: qk.careLinks(userId ?? ''),
    enabled: Boolean(userId),
    queryFn: async (): Promise<CareLinkWithProfiles[]> => {
      const sb = requireSupabase()
      const links = unwrap(
        await sb
          .from('care_links')
          .select('*')
          .eq('status', 'active')
          .or(`clinician_id.eq.${userId},patient_id.eq.${userId}`),
      )
      const ids = Array.from(new Set(links.flatMap((l) => [l.clinician_id, l.patient_id])))
      const profiles = ids.length
        ? unwrap(await sb.from('profiles').select('id, display_name, role').in('id', ids))
        : []
      const byId = new Map(profiles.map((p) => [p.id, p]))
      return links.map((l) => ({
        ...l,
        clinician: byId.get(l.clinician_id) ?? null,
        patient: byId.get(l.patient_id) ?? null,
      }))
    },
  })
}

export function useLinkClinician(userId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (code: string) => {
      const sb = requireSupabase()
      const { data, error, status } = await sb.rpc('link_clinician', { p_code: code.trim() })
      if (error) throw apiError(error, status)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.careLinks(userId) }),
  })
}

export function useRevokeLink(userId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (linkId: string) => {
      const sb = requireSupabase()
      const { error, status } = await sb
        .from('care_links')
        .update({ status: 'revoked', revoked_at: new Date().toISOString() })
        .eq('id', linkId)
      if (error) throw apiError(error, status)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.careLinks(userId) })
      void qc.invalidateQueries({ queryKey: qk.clinicBundle(userId) })
    },
  })
}

/* ------------------------------ Clinician bundle ------------------------------ */

export interface ClinicBundle {
  patients: ProfileRow[]
  links: CareLinkRow[]
  protocols: ProtocolRow[]
  doses: DoseRow[]
  symptoms: SymptomRow[]
  weights: MeasurementRow[]
}

/** One round of queries for the clinician dashboard (all linked patients). */
export function useClinicBundle(clinicianId: string | undefined) {
  return useQuery({
    queryKey: qk.clinicBundle(clinicianId ?? ''),
    enabled: Boolean(clinicianId),
    staleTime: 30_000,
    queryFn: async (): Promise<ClinicBundle> => {
      const sb = requireSupabase()
      const links = unwrap(
        await sb
          .from('care_links')
          .select('*')
          .eq('clinician_id', clinicianId!)
          .eq('status', 'active'),
      )
      const ids = links.map((l) => l.patient_id)
      if (ids.length === 0) {
        return { patients: [], links, protocols: [], doses: [], symptoms: [], weights: [] }
      }
      const since60 = subDays(new Date(), 60).toISOString()
      const since14 = subDays(new Date(), 14).toISOString()
      const [patients, protocols, doses, symptoms, weights] = await Promise.all([
        sb.from('profiles').select('*').in('id', ids),
        sb.from('protocols').select('*').in('patient_id', ids).eq('status', 'active'),
        sb.from('doses').select('*').in('patient_id', ids).gte('administered_at', since60),
        sb.from('symptoms').select('*').in('patient_id', ids).gte('occurred_at', since14),
        sb
          .from('measurements')
          .select('*')
          .in('patient_id', ids)
          .eq('kind', 'weight')
          .gte('measured_at', since60)
          .order('measured_at', { ascending: false }),
      ])
      return {
        patients: unwrap(patients),
        links,
        protocols: unwrap(protocols),
        doses: unwrap(doses),
        symptoms: unwrap(symptoms),
        weights: unwrap(weights),
      }
    },
  })
}

/* ------------------------------ Clinical notes ------------------------------ */

export function useClinicalNotes(patientId: string | undefined) {
  return useQuery({
    queryKey: qk.clinicalNotes(patientId ?? ''),
    enabled: Boolean(patientId),
    queryFn: async (): Promise<ClinicalNoteRow[]> => {
      const sb = requireSupabase()
      return unwrap(
        await sb
          .from('clinical_notes')
          .select('*')
          .eq('patient_id', patientId!)
          .order('created_at', { ascending: false }),
      )
    },
  })
}

export function useAddClinicalNote(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'clinical_notes'>) => {
      const sb = requireSupabase()
      return unwrap(await sb.from('clinical_notes').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.clinicalNotes(patientId) }),
  })
}

export function useDeleteClinicalNote(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = requireSupabase()
      const { error, status } = await sb.from('clinical_notes').delete().eq('id', id)
      if (error) throw apiError(error, status)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.clinicalNotes(patientId) }),
  })
}

/* ------------------------------ Compound notes (wiki) ------------------------------ */

export function useCompoundNotes(compoundId: string) {
  return useQuery({
    queryKey: qk.compoundNotes(compoundId),
    queryFn: async (): Promise<CompoundNoteRow[]> => {
      const sb = requireSupabase()
      return unwrap(await sb.from('compound_notes').select('*').eq('compound_id', compoundId))
    },
  })
}

export function useSaveCompoundNote(clinicianId: string, compoundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: string) => {
      const sb = requireSupabase()
      if (body.trim() === '') {
        const { error, status } = await sb
          .from('compound_notes')
          .delete()
          .eq('clinician_id', clinicianId)
          .eq('compound_id', compoundId)
        if (error) throw apiError(error, status)
        return null
      }
      return unwrap(
        await sb
          .from('compound_notes')
          .upsert(
            { clinician_id: clinicianId, compound_id: compoundId, body },
            { onConflict: 'clinician_id,compound_id' },
          )
          .select('*')
          .single(),
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.compoundNotes(compoundId) }),
  })
}

/* ------------------------------ Saved protocols ------------------------------ */

/**
 * My saved regimens plus those saved by people I share my control with
 * (RLS returns both), so a clinician's standard protocols are one tap away.
 */
export function useSavedProtocols(userId: string | undefined) {
  return useQuery({
    queryKey: qk.savedProtocols(userId ?? ''),
    enabled: Boolean(userId),
    queryFn: async (): Promise<SavedProtocolRow[]> => {
      const sb = requireSupabase()
      return unwrap(await sb.from('saved_protocols').select('*').order('name'))
    },
  })
}

export function useSaveSavedProtocol(userId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Insert<'saved_protocols'> & { id?: string }) => {
      const sb = requireSupabase()
      if (input.id) {
        const { id, ...patch } = input
        return unwrap(
          await sb.from('saved_protocols').update(patch).eq('id', id).select('*').single(),
        )
      }
      return unwrap(await sb.from('saved_protocols').insert(input).select('*').single())
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.savedProtocols(userId) }),
  })
}

export function useDeleteSavedProtocol(userId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = requireSupabase()
      const { error, status } = await sb.from('saved_protocols').delete().eq('id', id)
      if (error) throw apiError(error, status)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.savedProtocols(userId) }),
  })
}

/* --------------------------- Alerts marked as read --------------------------- */

/** Alerts (and decisions) the user already dealt with; their keys never show up again. */
export const alertDismissalsOptions = (userId: string) =>
  queryOptions({
    queryKey: qk.alertDismissals(userId),
    queryFn: async (): Promise<AlertDismissalRow[]> => {
      const sb = requireSupabase()
      return unwrap(
        await sb.from('alert_dismissals').select('*').order('created_at', { ascending: false }),
      )
    },
  })

export function useAlertDismissals(userId: string | undefined) {
  return useQuery({ ...alertDismissalsOptions(userId ?? ''), enabled: Boolean(userId) })
}

/** Mark one or more alerts as read. Optimistic: the alert disappears at once. */
export function useDismissAlert(userId: string) {
  const qc = useQueryClient()
  const key = qk.alertDismissals(userId)
  return useMutation({
    mutationFn: async (keys: string | string[]) => {
      const sb = requireSupabase()
      const rows = (Array.isArray(keys) ? keys : [keys]).map((alert_key) => ({
        user_id: userId,
        alert_key,
      }))
      const { error, status } = await sb
        .from('alert_dismissals')
        .upsert(rows, { onConflict: 'user_id,alert_key', ignoreDuplicates: true })
      if (error) throw apiError(error, status)
    },
    onMutate: async (keys) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<AlertDismissalRow[]>(key)
      const added = (Array.isArray(keys) ? keys : [keys]).map((alert_key): AlertDismissalRow => ({
        id: `local-${alert_key}`,
        user_id: userId,
        alert_key,
        created_at: new Date().toISOString(),
      }))
      qc.setQueryData<AlertDismissalRow[]>(key, [...added, ...(previous ?? [])])
      return { previous }
    },
    onError: (_e, _keys, ctx) => qc.setQueryData(key, ctx?.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

/** Bring one or more dismissed alerts back. */
export function useRestoreAlert(userId: string) {
  const qc = useQueryClient()
  const key = qk.alertDismissals(userId)
  return useMutation({
    mutationFn: async (alertKeys: string | string[]) => {
      const sb = requireSupabase()
      const { error, status } = await sb
        .from('alert_dismissals')
        .delete()
        .eq('user_id', userId)
        .in('alert_key', Array.isArray(alertKeys) ? alertKeys : [alertKeys])
      if (error) throw apiError(error, status)
    },
    onMutate: async (alertKeys) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<AlertDismissalRow[]>(key)
      const gone = new Set(Array.isArray(alertKeys) ? alertKeys : [alertKeys])
      qc.setQueryData<AlertDismissalRow[]>(
        key,
        (previous ?? []).filter((d) => !gone.has(d.alert_key)),
      )
      return { previous }
    },
    onError: (_e, _k, ctx) => qc.setQueryData(key, ctx?.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

/**
 * Start everything the home screen needs at once, alongside the profile, instead of asking
 * for each table after the previous one answers. Data already in the (persisted) cache and
 * still fresh is not asked for again; a failed prefetch is left for the screen to retry.
 */
export function prefetchCore(qc: QueryClient, userId: string): Promise<unknown> {
  return Promise.allSettled([
    qc.prefetchQuery(protocolsOptions(userId)),
    qc.prefetchQuery(dosesOptions(userId, SHARED_WINDOW_DAYS)),
    qc.prefetchQuery(inventoryOptions(userId)),
    qc.prefetchQuery(measurementsOptions(userId, SHARED_WINDOW_DAYS)),
    qc.prefetchQuery(alertDismissalsOptions(userId)),
    qc.prefetchQuery(supplementsOptions(userId)),
    qc.prefetchQuery(supplementLogsOptions(userId, SHARED_WINDOW_DAYS)),
  ])
}
