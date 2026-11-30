import { describe, expect, it } from 'vitest'
import type { Badge, BadgeHolder } from '@dash4/shared'
import { badgeSource, inMonths, SAMPLE_PERSON } from '../src/utils/badges'

const template = { next_number_preview: 'C-0007', default_validity_months: 6, client: { id: 1, name: 'CBAO' }, project: null }

describe('aperçu des badges', () => {
  it('calcule une date dans n mois', () => {
    expect(inMonths(6, new Date(2026, 10, 30))).toBe('2027-05-30')
    expect(inMonths(12, new Date(2026, 0, 5))).toBe('2027-01-05')
  })

  it('prend la personne exemple, avec le client du modèle et le prochain numéro', () => {
    const s = badgeSource(template)
    expect(s.firstname).toBe(SAMPLE_PERSON.firstname)
    expect(s.company).toBe('CBAO')
    expect(s.number).toBe('C-0007')
    expect(s.client).toBe('CBAO')
    expect(s.valid_until).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('prend la personne choisie dans l’annuaire', () => {
    const person = { firstname: 'Moussa', lastname: 'Diop', company: 'Sous-traitant', extra_1: 'Équipe A' } as BadgeHolder
    const s = badgeSource(template, person)
    expect(s).toMatchObject({ firstname: 'Moussa', lastname: 'Diop', company: 'Sous-traitant', extra_1: 'Équipe A', number: 'C-0007' })
  })

  it('prend le badge : son numéro, sa validité, son projet', () => {
    const badge = { firstname: 'Awa', lastname: 'Ndiaye', number: 'C-0001', valid_until: '2027-01-31', project: { id: 2, name: 'Siège' }, client: null } as unknown as Badge
    expect(badgeSource(template, null, badge)).toMatchObject({ firstname: 'Awa', number: 'C-0001', valid_until: '2027-01-31', project: 'Siège', client: 'CBAO' })
  })
})
