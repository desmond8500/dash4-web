import { describe, expect, it } from 'vitest'
import type { PortalEquipment, PortalQuoteRow } from '@dash4/shared'
import { daysLabel, equipmentByLevel, equipmentTotals, invoiceTag, quotesByProject, quoteTag } from '../src/portal/portal'
import { notificationTarget } from '../src/utils/notifications'

describe('espace client', () => {
  it('traduit les statuts pour le client', () => {
    expect(quoteTag({ value: 'sent', label: 'Envoyé' }).value).toBe('À étudier')
    expect(quoteTag({ value: 'accepted', label: 'Accepté' })).toEqual({ value: 'Accepté', severity: 'success' })
    expect(invoiceTag({ value: 'issued', label: 'Émise' }).value).toBe('À régler')
  })

  const eq = (id: number, name: string, more: Partial<PortalEquipment> = {}): PortalEquipment => ({ id, name, model: null, location: null, level: null, room: null, article: null, quantity: 1, status: { value: 'installed', label: 'Posé' }, secondary: false, ...more })
  const rdc = { name: 'RDC', building: 'Siège' }

  it('range les équipements par niveau, un secondaire sous son principal', () => {
    const rows = [eq(1, 'Sans niveau'), eq(2, 'Enregistreur', { level: rdc }), eq(3, 'Disque', { secondary: true }), eq(4, 'Caméra', { level: { name: 'R+1', building: 'Siège' } }), eq(5, 'Dôme', { level: rdc })]
    const ids = (building: string | null) => equipmentByLevel(rows, building).map((l) => [l.name, l.rows.map((e) => e.id)])
    expect(ids('Siège')).toEqual([['RDC', [2, 3, 5]], ['R+1', [4]], [null, [1]]])
    expect(ids(null)[0]?.[0]).toBe('Siège · RDC')
    // API plus ancienne : l'emplacement sert de niveau
    expect(equipmentByLevel([eq(6, 'Dôme', { level: undefined, location: 'RDC' })], null)[0]?.name).toBe('RDC')
  })

  it('totalise par article, sinon par désignation et modèle', () => {
    const article = { id: 7, name: 'Caméra dôme 4 MP' }
    const rows = [eq(1, 'Caméra entrée', { article, quantity: 3 }), eq(2, 'Caméra parking', { article, quantity: 2 }), eq(3, 'Sirène', { model: 'S1' }), eq(4, 'sirène', { model: 'S1', quantity: 4 }), eq(5, 'Sirène', { model: 'S2' })]
    expect(equipmentTotals(rows).map((t) => [t.name, t.quantity])).toEqual([['Caméra dôme 4 MP', 5], ['Sirène · S1', 5], ['Sirène · S2', 1]])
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
