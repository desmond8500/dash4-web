import { describe, expect, it } from 'vitest'
import { visibleMenu } from '../src/menu'
import { applyArticle, equipmentForm, equipmentPayload, progressColor, reservesSummary } from '../src/utils/site'

describe('suivi de chantier', () => {
  it('prépare un équipement : champs vides à null, caractéristiques sans libellé retirées', () => {
    const f = { ...equipmentForm(null, 4), name: ' NVR ', quantity: 0, room_id: 9, level_id: 2, characteristics: [{ label: 'IP', value: ' 10.0.0.2 ' }, { label: ' ', value: 'x' }] }
    expect(equipmentPayload(f)).toMatchObject({ name: 'NVR', type: null, quantity: 1, parent_id: 4, room_id: 9, level_id: null, characteristics: [{ label: 'IP', value: '10.0.0.2' }] })
  })

  it('résume les réserves et colore l\'avancement', () => {
    expect(reservesSummary([])).toBe('Aucune réserve')
    expect(reservesSummary([{ text: 'a', lifted_at: '2026-11-19' }, { text: 'b', lifted_at: null }])).toBe('2 réserves, 1 levée')
    expect(progressColor(100)).toContain('green')
    expect(progressColor(10)).toContain('orange')
  })

  it('n\'ajoute pas d\'entrée de menu (le chantier est un onglet du projet)', () => {
    expect(visibleMenu(() => true).some((e) => e.label === 'Chantier')).toBe(false)
  })
})

describe('article d’un équipement', () => {
  const camera = { id: 1, designation: 'Caméra dôme 4 MP', reference: 'DS-2CD2143G2-I' }
  const nvr = { id: 2, designation: 'Enregistreur 8 voies', reference: ' DS-7608NXI ' }

  it('remplit le modèle avec la référence de l’article, et le nom avec sa désignation', () => {
    const f = applyArticle(equipmentForm(), camera)
    expect(f).toMatchObject({ article_id: 1, model: 'DS-2CD2143G2-I', name: 'Caméra dôme 4 MP' })
  })

  it('remplace ce qui venait de l’article d’avant, garde ce qui a été saisi à la main', () => {
    const first = applyArticle(equipmentForm(), camera)
    expect(applyArticle(first, nvr, camera)).toMatchObject({ article_id: 2, model: 'DS-7608NXI', name: 'Enregistreur 8 voies' })
    const typed = { ...first, model: 'Modèle saisi', name: 'Caméra entrée' }
    expect(applyArticle(typed, nvr, camera)).toMatchObject({ article_id: 2, model: 'Modèle saisi', name: 'Caméra entrée' })
  })

  it('garde le modèle si l’article n’a pas de référence ; sans article, seul l’article est retiré', () => {
    const f = applyArticle({ ...equipmentForm(), model: 'X1' }, { id: 3, designation: 'Câble', reference: null })
    expect(f.model).toBe('X1')
    expect(applyArticle(f, null, camera)).toMatchObject({ article_id: null, model: 'X1', name: 'Câble' })
  })
})
