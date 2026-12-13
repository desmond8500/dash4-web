import { describe, expect, it } from 'vitest'
import { planLegend, type PlanIcon, type PlanMarker } from '@dash4/shared'
import { clipLowerHalf, dxfName, planToDxf, trueColor } from '../src/utils/planDxf'

const icon = (id: number, over: Partial<PlanIcon> = {}): PlanIcon => ({
  id,
  name: `Icône ${id}`,
  category: 'Vidéosurveillance',
  symbol: 'circle',
  code: 'DOF',
  color: '#e11d48',
  text_color: '#ffffff',
  secondary_color: null,
  file_path: null,
  mime: null,
  articles_count: 0,
  updated_at: null,
  ...over,
})
const marker = (id: number, over: Partial<PlanMarker> = {}): PlanMarker => ({
  id,
  client_uuid: null,
  equipment_id: null,
  plan_icon_id: 1,
  installed_system_id: 1,
  icon_id: 1,
  layer_id: 1,
  page: 1,
  x: 0.5,
  y: 0.25,
  size: 0.05,
  rotation: 90,
  mirrored: false,
  label: null,
  show_label: false,
  color: null,
  ...over,
})

function build(markers: PlanMarker[], icons: PlanIcon[]) {
  const map = new Map(icons.map((i) => [i.id, i]))
  return planToDxf({
    title: 'Niveau R+1',
    width: 1000,
    height: 600,
    markers,
    icons: map,
    layerName: (m) => (m.layer_id === 1 ? 'Vidéosurveillance' : 'Sans système'),
    labelOf: (m) => m.label,
    equipmentName: (id) => (id ? `Équipement ${id}` : null),
    legend: planLegend(markers, icons),
    background: 'fond.png',
  })
}

describe('export DXF des plans', () => {
  it('nettoie les noms de calque et lit les couleurs', () => {
    expect(dxfName("Contrôle d'accès / badges")).toBe("Contrôle d'accès badges")
    expect(dxfName('  ')).toBe('SANS_NOM')
    expect(trueColor('#e11d48')).toBe(0xe11d48)
    expect(trueColor('nimp', 7)).toBe(7)
  })

  it('coupe un contour à mi-hauteur pour la seconde couleur', () => {
    const half = clipLowerHalf([[0, 0], [24, 0], [24, 24], [0, 24]])
    expect(Math.min(...half.map((p) => p[1]))).toBe(12)
    expect(clipLowerHalf([[0, 0], [24, 0], [24, 4]])).toEqual([])
  })

  it('écrit un calque par système, le fond, les blocs et la légende', () => {
    const r = build([marker(1, { label: 'CAM-1' }), marker(2, { mirrored: true, layer_id: null, color: '#2563eb' })], [icon(1)])
    expect(r.layers).toEqual(['FOND', 'Vidéosurveillance', 'Sans système', 'LEGENDE'])
    // Repère normal, repère retourné bleu, puis entrées de la légende (sans attributs)
    expect(r.blocks).toBe(4)
    expect(r.dxf).toContain('AC1021')
    expect(r.dxf).toContain('fond.png')
    expect(r.dxf).toContain('CAM-1')
    expect(r.dxf).toContain('LÉGENDE — Niveau R+1')
    // Insertion : rotation inversée (sens trigonométrique), Y retourné
    expect(r.dxf).toMatch(/\nINSERT\n[\s\S]*?\n10\n500\n20\n450\n/)
    expect(r.dxf).toMatch(/\n50\n-90\n/)
  })

  it('demande les images des icônes image, une par teinte', () => {
    const r = build(
      [marker(1, { icon_id: 2 }), marker(2, { icon_id: 2, color: '#16a34a' }), marker(3, { icon_id: 3 })],
      [icon(2, { file_path: 'plan-icons/2/file', tintable: true, symbol: null }), icon(3, { file_path: 'plan-icons/3/file', symbol: null })],
    )
    expect(r.images.map((i) => i.path).sort()).toEqual(['icones/icone_2_16a34a.png', 'icones/icone_2_e11d48.png', 'icones/icone_3.png'])
  })
})
