import { describe, expect, it } from 'vitest'
import type { Badge, BadgeHolder } from '@dash4/shared'
import type { AppNotification } from '@dash4/shared'
import { badgeSource, crop34, inMonths, SAMPLE_PERSON } from '../src/utils/badges'
import { notificationTarget } from '../src/utils/notifications'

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

describe('photo par webcam', () => {
  it('garde le plus grand cadre 3:4 au centre de l’image', () => {
    expect(crop34(1280, 960)).toEqual({ sx: 280, sy: 0, sw: 720, sh: 960 })
    expect(crop34(600, 1000)).toEqual({ sx: 0, sy: 100, sw: 600, sh: 800 })
    expect(crop34(300, 400)).toEqual({ sx: 0, sy: 0, sw: 300, sh: 400 })
    expect(crop34(0, 400)).toEqual({ sx: 0, sy: 0, sw: 0, sh: 0 })
  })
})

describe('alerte d’expiration', () => {
  it('mène aux personnes du modèle', () => {
    const n = { kind: 'badge.expiring', badge_template_id: 4 } as AppNotification
    expect(notificationTarget(n)).toEqual({ name: 'badge-template', params: { id: 4 }, query: { onglet: 'personnes' } })
  })
})
