import { describe, expect, it } from 'vitest'
import { daysLabel, invoiceTag, quoteTag } from '../src/portal/portal'
import { notificationTarget } from '../src/utils/notifications'

describe('espace client', () => {
  it('traduit les statuts pour le client', () => {
    expect(quoteTag({ value: 'sent', label: 'Envoyé' }).value).toBe('À étudier')
    expect(quoteTag({ value: 'accepted', label: 'Accepté' })).toEqual({ value: 'Accepté', severity: 'success' })
    expect(invoiceTag({ value: 'issued', label: 'Émise' }).value).toBe('À régler')
  })

  it('écrit les dates d’intervention', () => {
    expect(daysLabel('2027-01-12', '2027-01-12')).toBe('Le 12/01/2027')
    expect(daysLabel('2027-01-12', '2027-01-14')).toBe('Du 12/01/2027 au 14/01/2027')
    expect(daysLabel(null, null)).toBe('')
  })

  it('mène de la notification à la question du client', () => {
    expect(notificationTarget({ id: 'a', kind: 'quote.question', title: '', body: '', quote_id: 4, read_at: null, created_at: null })).toEqual({ name: 'quote', params: { id: 4 }, query: { onglet: 'client' } })
  })
})
