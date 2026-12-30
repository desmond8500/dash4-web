import { describe, expect, it } from 'vitest'
import type { PortalQuoteRow } from '@dash4/shared'
import { daysLabel, invoiceTag, quotesByProject, quoteTag } from '../src/portal/portal'
import { notificationTarget } from '../src/utils/notifications'

describe('espace client', () => {
  it('traduit les statuts pour le client', () => {
    expect(quoteTag({ value: 'sent', label: 'Envoyé' }).value).toBe('À étudier')
    expect(quoteTag({ value: 'accepted', label: 'Accepté' })).toEqual({ value: 'Accepté', severity: 'success' })
    expect(invoiceTag({ value: 'issued', label: 'Émise' }).value).toBe('À régler')
  })

  it('range les devis par projet, ceux sans projet à la fin', () => {
    const q = (id: number, project: PortalQuoteRow['project']) => ({ id, project }) as PortalQuoteRow
    const siege = { id: 2, name: 'Siège', visible: true }
    const groups = quotesByProject([q(9, null), q(8, siege), q(7, { id: 3, name: 'Agence', visible: false }), q(6, siege)])
    expect(groups.map((g) => [g.project?.name ?? null, g.quotes.map((x) => x.id)])).toEqual([['Siège', [8, 6]], ['Agence', [7]], [null, [9]]])
    expect(quotesByProject([])).toEqual([])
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
