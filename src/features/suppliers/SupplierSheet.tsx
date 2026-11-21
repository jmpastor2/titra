import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePatientScope } from '@/app/scope'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { Sheet } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import type { SupplierRow } from '@/data/database.types'
import { useDeleteSupplier, useSaveSupplier } from '@/data/hooks'
import { normaliseUrl } from './url'

/** Add or edit a supplier: a name, an optional link and notes (discount codes, shipping…). */
export function SupplierSheet({
  supplier,
  onClose,
}: {
  /** null to add a new one. */
  supplier: SupplierRow | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { patientId } = usePatientScope()
  const { toast } = useToast()
  const save = useSaveSupplier(patientId)
  const remove = useDeleteSupplier(patientId)
  const [name, setName] = useState(supplier?.name ?? '')
  const [url, setUrl] = useState(supplier?.url ?? '')
  const [notes, setNotes] = useState(supplier?.notes ?? '')

  const link = url.trim() ? normaliseUrl(url) : null
  const urlOk = !url.trim() || link !== null
  const valid = name.trim().length > 0 && urlOk

  async function submit() {
    if (!valid) return
    try {
      await save.mutateAsync({
        ...(supplier ? { id: supplier.id } : {}),
        patient_id: patientId,
        name: name.trim(),
        url: link,
        notes: notes.trim() || null,
      })
      toast(t('suppliers.saved', { name: name.trim() }), 'success')
      onClose()
    } catch {
      toast(t('common.error'), 'error')
    }
  }

  async function del() {
    if (!supplier) return
    try {
      await remove.mutateAsync(supplier.id)
      toast(t('suppliers.deleted', { name: supplier.name }), 'info')
      onClose()
    } catch {
      toast(t('common.error'), 'error')
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={supplier ? t('suppliers.edit') : t('suppliers.add')}
      footer={
        <Button block size="lg" loading={save.isPending} disabled={!valid} onClick={submit}>
          {t('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 py-1">
        <Field label={t('suppliers.name')}>
          {(id) => (
            <Input id={id} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          )}
        </Field>
        <Field
          label={`${t('suppliers.url')} · ${t('common.optional')}`}
          hint={t('suppliers.urlHint')}
          error={urlOk ? undefined : t('suppliers.urlInvalid')}
        >
          {(id, describedBy) => (
            <Input
              id={id}
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              value={url}
              invalid={!urlOk}
              aria-describedby={describedBy}
              placeholder="https://"
              onChange={(e) => setUrl(e.target.value)}
            />
          )}
        </Field>
        <Field label={`${t('common.notes')} · ${t('common.optional')}`}>
          {(id) => (
            <Textarea
              id={id}
              rows={3}
              value={notes}
              placeholder={t('suppliers.notesPlaceholder')}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
        </Field>
        {supplier && (
          <Button variant="ghost" loading={remove.isPending} onClick={del} className="text-danger">
            {t('suppliers.delete')}
          </Button>
        )}
      </div>
    </Sheet>
  )
}
