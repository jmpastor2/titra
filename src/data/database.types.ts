/**
 * Database row types mirroring supabase/migrations. Hand-maintained in the
 * shape produced by `supabase gen types typescript` so the client is fully typed.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type UserRole = 'patient' | 'clinician'
export type CareLinkStatus = 'active' | 'revoked'
export type ProtocolStatus = 'active' | 'paused' | 'completed' | 'archived'
export type MeasurementKind =
  | 'weight'
  | 'waist'
  | 'body_fat_pct'
  | 'lean_mass'
  | 'bp_systolic'
  | 'bp_diastolic'
  | 'heart_rate'
  | 'glucose_fasting'
  | 'glucose_random'
  | 'hba1c'
  | 'steps'
  | 'protein_g'
  | 'resistance_session'
  | 'sleep_hours'
  | 'energy'
  | 'sleep_quality'
  | 'mood'
  | 'recovery'
  | 'libido'
  | 'appetite'
  | 'focus'
  | 'hydration_ml'
  | 'hip'
  | 'chest'
  | 'arm'
  | 'thigh'
export type SymptomKind =
  | 'nausea'
  | 'vomiting'
  | 'diarrhea'
  | 'constipation'
  | 'reflux'
  | 'bloating'
  | 'abdominal_pain'
  | 'fatigue'
  | 'dizziness'
  | 'headache'
  | 'hypoglycemia'
  | 'injection_site_reaction'
  | 'appetite_loss'
  | 'food_noise'
  | 'mood_change'
  | 'hair_loss'
  | 'palpitations'
  | 'other'
export type InventoryForm = 'pen' | 'vial' | 'tablet' | 'cartridge'

export type ProfileRow = {
  id: string
  role: UserRole
  display_name: string
  locale: 'es' | 'en'
  unit_system: 'metric' | 'imperial'
  clinic_code: string | null
  birth_year: number | null
  sex: 'M' | 'F' | 'O' | null
  height_cm: number | null
  goal_weight_kg: number | null
  protein_g_per_kg: number
  onboarded: boolean
  /** Push reminders for due doses (migration 3). */
  reminders_enabled: boolean
  /** Minutes before each administration to send the reminder, 0–120. */
  reminder_lead_minutes: number
  created_at: string
  updated_at: string
}

export type CareLinkRow = {
  id: string
  clinician_id: string
  patient_id: string
  status: CareLinkStatus
  created_at: string
  revoked_at: string | null
}

export type ProtocolRow = {
  id: string
  patient_id: string
  created_by: string | null
  compound_id: string
  name: string
  route: string
  unit: string
  start_date: string
  /** Deprecated: superseded by `times`, kept for rows created before migration 2. */
  time_of_day: string
  times: string[]
  steps: Json
  /** StackComponent[]: extra compounds given in the same administration. */
  components: Json
  status: ProtocolStatus
  template_id: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type InventoryRow = {
  id: string
  patient_id: string
  compound_id: string
  form: InventoryForm
  label: string
  total_mg: number
  remaining_mg: number
  concentration_mg_per_ml: number | null
  /** Bacteriostatic water used to reconstitute, in mL. */
  diluent_ml: number | null
  /** Blend vials: the other compounds and their mg, [{ compoundId, mg }] (migration 4). */
  components: Json
  opened_at: string | null
  expires_at: string | null
  lot: string | null
  storage_notes: string | null
  archived: boolean
  /** Where it was bought (migration 8). */
  supplier_id: string | null
  /** What it cost, in the person's currency. */
  price: number | null
  /** When it ended and how; null while it is still in use or in reserve. */
  finished_at: string | null
  finish_reason: FinishReason | null
  created_at: string
  updated_at: string
}

/** How a vial ended: as the count said, before it (the usual surprise), past its date, or lost. */
export type FinishReason = 'used_up' | 'early' | 'expired' | 'lost'

/** A place the person buys from. Theirs alone: the app never suggests any. */
export type SupplierRow = {
  id: string
  patient_id: string
  name: string
  url: string | null
  notes: string | null
  favorite: boolean
  created_at: string
  updated_at: string
}

export type SupplementKind =
  'sport' | 'vitamin' | 'mineral' | 'omega' | 'amino' | 'herbal' | 'other'
export type SupplementUnit = 'mg' | 'mcg' | 'g' | 'UI' | 'caps' | 'ml'

/** Something taken by mouth on a schedule: vitamin D, magnesium, iron… */
export type SupplementRow = {
  id: string
  patient_id: string
  name: string
  kind: SupplementKind
  amount: number | null
  unit: SupplementUnit
  /** "HH:MM", one per daily take. */
  times: string[]
  /** ISO weekdays (1 = Monday … 7 = Sunday); empty = every day. */
  weekdays: number[]
  active: boolean
  notes: string | null
  created_at: string
  updated_at: string
}

export type SupplementLogRow = {
  id: string
  patient_id: string
  supplement_id: string
  /** The planned take it covers (day + schedule time); null when off schedule. */
  planned_at: string | null
  taken_at: string
  created_at: string
}

export type DoseRow = {
  id: string
  patient_id: string
  protocol_id: string | null
  compound_id: string
  dose_mg: number
  administered_at: string
  site_id: string | null
  inventory_id: string | null
  /** Groups the rows of one administration (e.g. a Mod GRF + ipamorelin syringe). */
  batch_id: string | null
  /** The planned administration this dose covers; null = matched by time (migration 5). */
  planned_at: string | null
  notes: string | null
  created_at: string
}

/** An alert the user marked as read; its key never shows up again (migration 5). */
export type AlertDismissalRow = {
  id: string
  user_id: string
  alert_key: string
  created_at: string
}

export type SymptomRow = {
  id: string
  patient_id: string
  occurred_at: string
  kind: SymptomKind
  severity: number
  notes: string | null
  created_at: string
}

export type MeasurementRow = {
  id: string
  patient_id: string
  measured_at: string
  kind: MeasurementKind
  value: number
  unit: string
  notes: string | null
  source: string
  created_at: string
}

export type LabResultRow = {
  id: string
  patient_id: string
  drawn_at: string
  analyte: string
  value: number
  unit: string
  ref_low: number | null
  ref_high: number | null
  notes: string | null
  created_at: string
}

export type ClinicalNoteRow = {
  id: string
  clinician_id: string
  patient_id: string
  body: string
  visible_to_patient: boolean
  created_at: string
  updated_at: string
}

export type CompoundNoteRow = {
  id: string
  clinician_id: string
  compound_id: string
  body: string
  created_at: string
  updated_at: string
}

export type SavedProtocolRow = {
  id: string
  owner_id: string
  name: string
  compound_id: string
  unit: string
  components: Json
  steps: Json
  times: string[]
  notes: string | null
  created_at: string
  updated_at: string
}

export type PushSubscriptionRow = {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  user_agent: string | null
  created_at: string
}

/** One pending push reminder, computed by the client and sent by the Edge Function. */
export type ReminderRow = {
  id: string
  user_id: string
  protocol_id: string
  occurrence_at: string
  fire_at: string
  compound_id: string
  title: string
  body: string
  url: string
  tolerance_minutes: number
  sent_at: string | null
  skipped_at: string | null
  created_at: string
}

/** Payload element of replace_reminders(). */
export type ReminderInput = Pick<
  ReminderRow,
  | 'protocol_id'
  | 'occurrence_at'
  | 'fire_at'
  | 'compound_id'
  | 'title'
  | 'body'
  | 'url'
  | 'tolerance_minutes'
>

/** Every sign-up starts pending; an admin approves or rejects it. */
export type AccessStatus = 'pending' | 'approved' | 'rejected'

export type AccessRow = {
  user_id: string
  status: AccessStatus
  is_admin: boolean
  requested_at: string
  decided_at: string | null
}

/** One person as the admin's access list shows them (`access_requests()`). */
export type AccessRequest = AccessRow & {
  email: string
  display_name: string
}

type WithOptional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>

type Table<Row, InsertOptional extends keyof Row> = {
  Row: Row
  Insert: WithOptional<Row, InsertOptional>
  Update: Partial<Row>
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        ProfileRow,
        | 'role'
        | 'display_name'
        | 'locale'
        | 'unit_system'
        | 'clinic_code'
        | 'birth_year'
        | 'sex'
        | 'height_cm'
        | 'goal_weight_kg'
        | 'protein_g_per_kg'
        | 'onboarded'
        | 'reminders_enabled'
        | 'reminder_lead_minutes'
        | 'created_at'
        | 'updated_at'
      >
      care_links: Table<CareLinkRow, 'id' | 'status' | 'created_at' | 'revoked_at'>
      protocols: Table<
        ProtocolRow,
        | 'id'
        | 'route'
        | 'unit'
        | 'time_of_day'
        | 'times'
        | 'components'
        | 'status'
        | 'template_id'
        | 'notes'
        | 'created_at'
        | 'updated_at'
      >
      inventory: Table<
        InventoryRow,
        | 'id'
        | 'form'
        | 'concentration_mg_per_ml'
        | 'diluent_ml'
        | 'components'
        | 'opened_at'
        | 'expires_at'
        | 'lot'
        | 'storage_notes'
        | 'archived'
        | 'supplier_id'
        | 'price'
        | 'finished_at'
        | 'finish_reason'
        | 'created_at'
        | 'updated_at'
      >
      suppliers: Table<
        SupplierRow,
        'id' | 'url' | 'notes' | 'favorite' | 'created_at' | 'updated_at'
      >
      supplements: Table<
        SupplementRow,
        | 'id'
        | 'kind'
        | 'amount'
        | 'unit'
        | 'times'
        | 'weekdays'
        | 'active'
        | 'notes'
        | 'created_at'
        | 'updated_at'
      >
      supplement_logs: Table<SupplementLogRow, 'id' | 'planned_at' | 'taken_at' | 'created_at'>
      doses: Table<
        DoseRow,
        | 'id'
        | 'protocol_id'
        | 'site_id'
        | 'inventory_id'
        | 'batch_id'
        | 'planned_at'
        | 'notes'
        | 'created_at'
      >
      alert_dismissals: Table<AlertDismissalRow, 'id' | 'created_at'>
      symptoms: Table<SymptomRow, 'id' | 'notes' | 'created_at'>
      measurements: Table<MeasurementRow, 'id' | 'notes' | 'source' | 'created_at'>
      lab_results: Table<LabResultRow, 'id' | 'ref_low' | 'ref_high' | 'notes' | 'created_at'>
      clinical_notes: Table<
        ClinicalNoteRow,
        'id' | 'visible_to_patient' | 'created_at' | 'updated_at'
      >
      compound_notes: Table<CompoundNoteRow, 'id' | 'created_at' | 'updated_at'>
      saved_protocols: Table<
        SavedProtocolRow,
        'id' | 'unit' | 'components' | 'times' | 'notes' | 'created_at' | 'updated_at'
      >
      push_subscriptions: Table<PushSubscriptionRow, 'id' | 'user_agent' | 'created_at'>
      reminders: Table<
        ReminderRow,
        'id' | 'url' | 'tolerance_minutes' | 'sent_at' | 'skipped_at' | 'created_at'
      >
      access: Table<AccessRow, 'status' | 'is_admin' | 'requested_at' | 'decided_at'>
    }
    Views: { [_ in never]: never }
    Functions: {
      link_clinician: { Args: { p_code: string }; Returns: CareLinkRow }
      is_my_patient: { Args: { p_patient: string }; Returns: boolean }
      is_my_clinician: { Args: { p_clinician: string }; Returns: boolean }
      replace_reminders: { Args: { p_rows: ReminderInput[] }; Returns: number }
      save_push_subscription: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string; p_user_agent?: string }
        Returns: string
      }
      access_requests: { Args: Record<string, never>; Returns: AccessRequest[] }
      decide_access: { Args: { p_user: string; p_status: AccessStatus }; Returns: undefined }
    }
    Enums: {
      user_role: UserRole
      care_link_status: CareLinkStatus
      protocol_status: ProtocolStatus
      measurement_kind: MeasurementKind
      symptom_kind: SymptomKind
      inventory_form: InventoryForm
    }
    CompositeTypes: { [_ in never]: never }
  }
}
