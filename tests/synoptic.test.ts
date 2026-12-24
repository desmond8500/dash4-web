import { describe, expect, it } from 'vitest'
import type { Site } from '@dash4/shared'
import { imagePrintHtml, printKind } from '../src/utils/printing'
import { defaultLinks, deviceKind, fit, orderedLevels, roundedPath, synopticData, synopticSummary, synopticSvg, synopticSystems, systemFamily, type SynopticSheet } from '../src/utils/synoptic'

type E = { name: string; type?: string; level: number | null; quantity?: number; status?: string; parent_id?: number; room_id?: number }
let id = 0
const eq = (e: E) => ({ id: ++id, name: e.name, type: e.type ?? null, level_id: e.level, room_id: e.room_id ?? null, quantity: e.quantity ?? 1, parent_id: e.parent_id ?? null, status: { value: e.status ?? 'planned', label: '' }, article: null })
const level = (i: number, name: string, rooms: number[] = []) => ({ id: i, name, position: i, description: null, rooms: rooms.map((r) => ({ id: r, name: `P${r}`, position: 0, description: null })) })
const site = (levels: ReturnType<typeof level>[], equipment: E[], name = 'Vidéosurveillance') => ({
  project: { id: 1, name: 'Chantier <Test>' },
  buildings: [{ id: 1, name: 'Bâtiment A', position: 0, description: null, levels }],
  systems: [{ id: 7, name, building_id: null, system: null, equipment: equipment.map(eq) }],
}) as unknown as Site
const of = (s: Site) => synopticData(s, s.buildings[0]!, s.systems[0]!)
const sheet: SynopticSheet = { project: 'Chantier <Test>', date: '24/12/2026', revision: 'A', format: 'A4', links: 'star', mainLabel: 'Fibre', floorLabel: 'Cat 6' }

describe('synoptique imagé', () => {
  it('reconnaît les appareils par leur nom puis leur type', () => {
    const kind = (name: string, type: string | null = null) => deviceKind({ name, type })
    expect(kind('Caméra dôme 4 Mpx')).toBe('dome')
    expect(kind('Caméra 4 Mpx', 'Dôme')).toBe('dome')
    expect(kind('Caméra tube')).toBe('bullet')
    expect(kind('Dôme PTZ')).toBe('ptz')
    expect(kind('Switch PoE 8 ports pour caméras')).toBe('switch')
    expect(kind('Support de caméra dôme')).toBe('other')
    expect(kind('NVR 32 voies')).toBe('nvr')
    expect(kind('Détecteur optique de fumée')).toBe('smoke')
    expect(kind('Déclencheur manuel')).toBe('callpoint')
    expect(kind('Centrale incendie')).toBe('panel')
    expect(kind('Hall', 'Lecteur de badge')).toBe('reader')
    expect(kind('Truc inconnu')).toBe('other')
  })

  it('regroupe par étage, du haut vers le bas, sans les déposés ni les sous-équipements', () => {
    const d = of(site([level(1, 'SS1'), level(2, 'RDC', [20]), level(3, 'R+1')], [
      { name: 'NVR', level: 2 }, { name: 'Disque 10 To', level: 2, parent_id: 1 },
      { name: 'Caméra dôme', level: 3, quantity: 2 }, { name: 'Dôme palier', level: 3 }, { name: 'Dôme déposé', level: 3, status: 'removed' },
      { name: 'Caméra tube', level: null, room_id: 20 }, { name: 'Caméra tube', level: null, quantity: 4 },
    ]))
    expect(d.levels.map((l) => l.name)).toEqual(['R+1', 'RDC', 'SS1'])
    expect(d.levels[0]!.groups).toEqual([{ kind: 'dome', label: 'Dôme', quantity: 3 }])
    expect(d.levels[1]!.groups.map((g) => g.kind)).toEqual(['nvr', 'bullet'])
    expect(d).toMatchObject({ head: { level: 1, kind: 'nvr' }, unplaced: 4, count: 9, family: 'video' })
    expect(synopticSummary(d)).toContain('SS1 : aucun appareil')
  })

  it('garde l’ordre du chantier quand un niveau n’est pas reconnu', () => {
    expect(orderedLevels([level(1, 'RDC'), level(2, 'Galerie')] as never).map((l) => l.name)).toEqual(['Galerie', 'RDC'])
  })

  it('propose la boucle pour l’incendie, l’étoile ailleurs', () => {
    expect(defaultLinks(systemFamily({ name: 'Détection incendie', system: null }))).toBe('loop')
    expect(defaultLinks(systemFamily({ name: 'Contrôle d’accès', system: null }))).toBe('star')
  })

  it('écarte les systèmes sans appareil', () => {
    const s = site([level(1, 'RDC')], [])
    expect(synopticSystems(s, s.buildings[0]!)).toEqual([])
  })

  it('dessine une feuille valide, au rapport A4, noms échappés', () => {
    const s = site([level(1, 'RDC'), level(2, 'R+1 <b>')], [{ name: 'NVR', level: 1 }, { name: 'Dôme', level: 2 }])
    for (const links of ['star', 'loop', 'none'] as const) {
      const r = synopticSvg(of(s), { ...sheet, links })
      const doc = new DOMParser().parseFromString(r.svg, 'image/svg+xml')
      expect(doc.querySelector('parsererror')).toBeNull()
      expect(r.svg).not.toMatch(/NaN|undefined|Infinity/)
      expect(r.svg).not.toContain('<Test>')
      expect(Math.max(r.width, r.height) / Math.min(r.width, r.height)).toBeCloseTo(Math.SQRT2, 2)
    }
  })

  it('reste dans la feuille pour toutes les formes de bâtiment', () => {
    for (const below of [0, 1, 2, 3]) for (const above of [0, 1, 2, 9, 30]) for (const links of ['star', 'loop'] as const) for (const onHead of [true, false]) {
      const levels = [...Array.from({ length: below }, (_, i) => level(i + 1, `SS${below - i}`)), level(50, 'RDC'), ...Array.from({ length: above }, (_, i) => level(51 + i, `R+${i + 1}`))]
      const items: E[] = [{ name: 'Centrale incendie', level: 50 }]
      for (const l of levels) if (l.id !== 50 || onHead) items.push({ name: 'Détecteur de fumée', level: l.id }, { name: 'Déclencheur', level: l.id }, { name: 'Sirène', level: l.id })
      const r = synopticSvg(of(site(levels, items, 'Incendie')), { ...sheet, links })
      expect(r.svg).not.toMatch(/NaN|undefined/)
      for (const m of r.svg.match(/<g id="links">(.*?)<\/g>/)![1]!.matchAll(/ d="([^"]+)"/g)) {
        for (const p of m[1]!.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
          expect(Number(p[1])).toBeGreaterThan(38)
          expect(Number(p[1])).toBeLessThan(r.width - 38)
          expect(Number(p[2])).toBeGreaterThan(38)
          expect(Number(p[2])).toBeLessThan(r.height - 38)
        }
      }
    }
  })

  it('coupe les textes trop longs et arrondit les coins', () => {
    expect(fit('Sous-sol', 80, 12)).toBe('Sous-sol')
    expect(fit('Résidence des Almadies', 60, 12)).toMatch(/^R.*…$/)
    expect(roundedPath([[0, 0], [10, 0], [10, 10]])).toBe('M0 0 L5 0 Q10 0 10 5 L10 10')
  })

  it('imprime la feuille à son format, sans marge', () => {
    expect(printKind('image/svg+xml')).toBe('image')
    expect(imagePrintHtml('x', 't', 'A3 landscape')).toContain('@page { size: A3 landscape; margin: 0 }')
    expect(imagePrintHtml('x', 't')).toContain('@page { margin: 10mm }')
  })
})
