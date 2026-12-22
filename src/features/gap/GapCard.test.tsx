import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Row } from '@/dev/fakeSupabase'
import { renderRoutes, storeWith, USER } from '@/features/protocols/testApp'
import i18n from '@/i18n'
import { GapCard } from './GapCard'

// Sunday, two weeks after the last dose: Wed 18, Fri 20, Mon 23, Wed 25 and Fri 27 went by.
const NOW = new Date('2026-11-29T12:00')
const plan = (id: string, compound: string, name: string): Row => ({
  id,
  patient_id: USER.id,
  created_by: USER.id,
  compound_id: compound,
  name,
  route: 'sc',
  unit: 'mg',
  start_date: '2026-11-09',
  time_of_day: '09:00',
  times: ['09:00'],
  steps: [{ doseMg: 4, intervalDays: 1, weekdays: [1, 3, 5], durationWeeks: 12 }],
  components: [],
  status: 'active',
  template_id: null,
  notes: null,
  created_at: '2026-11-09T00:00:00Z',
  updated_at: '2026-11-09T00:00:00Z',
})
const last = (id: string, compound: string): Row => ({
  id: `${id}-last`,
  patient_id: USER.id,
  protocol_id: id,
  compound_id: compound,
  dose_mg: 4,
  administered_at: new Date('2026-11-16T09:10').toISOString(),
  site_id: null,
  inventory_id: null,
  batch_id: null,
  planned_at: null,
  notes: null,
  created_at: '2026-11-16T09:10:00Z',
})

const show = () => {
  const store = storeWith({
    protocols: [plan('ss', 'ss-31', 'SS-31'), plan('mots', 'mots-c', 'MOTS-c')],
    doses: [last('ss', 'ss-31'), last('mots', 'mots-c')],
  })
  renderRoutes([{ path: '/', element: <GapCard now={NOW} /> }], '/', store)
  return store
}
const statuses = (rows: Row[]) => rows.map((p) => p.status)
const press = async (name: RegExp) => fireEvent.click(await screen.findByRole('button', { name }))

beforeAll(async () => {
  await i18n.changeLanguage('es')
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('GapCard', () => {
  it('asks once about every plan nobody wrote down', async () => {
    show()
    const card = await screen.findByRole('region', { name: 'Llevas 13 días sin apuntar' })
    expect(within(card).getAllByRole('checkbox', { checked: true })).toHaveLength(2)
    expect(card).toHaveTextContent('5 tomas sin apuntar')
    expect(card).toHaveTextContent('Se apuntan 10 tomas')
  })

  it('"Lo dejé" puts the plans on hold, and can be undone', async () => {
    const store = show()
    await press(/^Lo dejé/)
    await waitFor(() => expect(statuses(store.protocols!)).toEqual(['paused', 'paused']))
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    await press(/^Deshacer/)
    await waitFor(() => expect(statuses(store.protocols!)).toEqual(['active', 'active']))
  })

  it('"Sí las tomé" writes them at their hour, only for the plans left in', async () => {
    const store = show()
    fireEvent.click(await screen.findByRole('checkbox', { name: /MOTS-c/ }))
    await press(/^Sí las tomé/)
    await waitFor(() => expect(store.doses).toHaveLength(7))
    const added = store.doses!.filter((d) => d.planned_at)
    expect(added.map((d) => d.protocol_id)).toEqual(Array(5).fill('ss'))
    expect(added[0]!.administered_at).toBe(new Date('2026-11-18T09:00').toISOString())
    // The other plan is still to be answered; undoing takes back only what was written.
    expect(await screen.findByText('5 tomas apuntadas.')).toBeInTheDocument()
    expect(screen.getByRole('region')).toHaveTextContent('MOTS-c')
    await press(/^Deshacer/)
    await waitFor(() => expect(store.doses).toHaveLength(2))
  })

  it('"No las tomé, pero sigo" leaves plans and doses as they are and stops asking', async () => {
    const store = show()
    await press(/^No las tomé/)
    await waitFor(() => expect(store.alert_dismissals).toHaveLength(2))
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    expect(store.doses).toHaveLength(2)
    expect(statuses(store.protocols!)).toEqual(['active', 'active'])
  })
})
