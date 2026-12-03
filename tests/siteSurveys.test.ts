import { describe, expect, it } from 'vitest'
import { ApiError, newSiteSurveyDraft } from '@dash4/shared'
import { visibleMenu } from '../src/menu'
import { PENDING_KEY, isRetryable, mergeSurveys, readPending, surveyClientLabel, without, writePending } from '../src/utils/siteSurveys'

function memory() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data }
}

describe('visites de chantier hors ligne', () => {
  it('garde les cartes non envoyées dans le navigateur', () => {
    const storage = memory()
    const s = newSiteSurveyDraft('Selany')
    writePending(storage, { [s.uuid]: { survey: s, seq: 1 } })
    expect(readPending(storage)[s.uuid]?.survey.title).toBe('Selany')
    storage.setItem(PENDING_KEY, '{pas du json')
    expect(readPending(storage)).toEqual({})
    expect(readPending(undefined)).toEqual({})
    expect(without({ [s.uuid]: { survey: s, seq: 1 } }, s.uuid)).toEqual({})
  })

  it('renvoie plus tard sans réseau ou serveur indisponible, pas après un refus', () => {
    expect(isRetryable(new TypeError('Failed to fetch'))).toBe(true)
    expect(isRetryable(new ApiError(0, 'Réseau'))).toBe(true)
    expect(isRetryable(new ApiError(503, 'Maintenance'))).toBe(true)
    expect(isRetryable(new ApiError(422, 'Titre obligatoire'))).toBe(false)
    expect(isRetryable(new ApiError(403, 'Interdit'))).toBe(false)
  })

  it('affiche les versions locales à la place de celles du serveur, les nouvelles en tête', () => {
    const a = { ...newSiteSurveyDraft('A'), id: 1 }
    const b = { ...newSiteSurveyDraft('B'), id: 2 }
    const c = newSiteSurveyDraft('C')
    const list = mergeSurveys([a, b], {
      [a.uuid]: { survey: { ...a, title: 'A modifiée' }, seq: 1 },
      [b.uuid]: { survey: b, seq: 2, deleted: true },
      [c.uuid]: { survey: c, seq: 3 },
    })
    expect(list.map((s) => s.title)).toEqual(['C', 'A modifiée'])
  })

  it('nomme le client ou le prospect', () => {
    const s = newSiteSurveyDraft()
    expect(surveyClientLabel(s)).toBe('—')
    expect(surveyClientLabel({ ...s, prospect: { ...s.prospect, contact_name: 'Awa Ndiaye' } })).toBe('Awa Ndiaye')
    expect(surveyClientLabel({ ...s, client_id: 3, client: { id: 3, name: 'SCI Selany' } })).toBe('SCI Selany')
  })

  it('montre le menu avec site_surveys.view ou .own', () => {
    const labels = (perms: string[]) => visibleMenu((needed) => needed.some((p) => perms.includes(p))).map((e) => e.label)
    expect(labels(['site_surveys.view.own'])).toContain('Visites de chantier')
    expect(labels(['quotes.view'])).not.toContain('Visites de chantier')
  })
})
