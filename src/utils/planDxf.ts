import {
  Attdef,
  Attrib,
  DxfWriter,
  HatchBoundaryPaths,
  HatchPolylineBoundary,
  HatchPredefinedPatterns,
  LayerFlags,
  LWPolylineFlags,
  SeqEnd,
  TextHorizontalAlignment,
  TextVerticalAlignment,
  Units,
  pattern,
  point3d,
  vertex,
} from '@tarikjabiri/dxf'
import { codeFontSize, groupLegend, isTintableIcon, markerColor, parseHexColor, planSymbol, type LegendEntry, type PlanIcon, type PlanMarker } from '@dash4/shared'
import { legendLayout, legendScale } from '@/utils/planRender'
import { flattenPath, type Pt } from '@/utils/svgPath'

/**
 * Export d'un plan en DXF (AutoCAD 2007 et suivants, texte UTF-8).
 *
 * - Unité : 1 = 1 pixel de l'image du plan (à mettre à l'échelle dans le logiciel de DAO avec une cote connue).
 * - Fond : image liée (`fond.png`, dans le même dossier que le DXF), calque « FOND » verrouillé.
 * - Repères : un bloc par icône (et couleur, et sens), inséré sur le calque de son système, avec rotation ;
 *   attributs NOM (visible), EQUIPEMENT, SYSTEME, ICONE (masqués, pour l'extraction de données).
 * - Symboles : formes pleines (HATCH) et contours, code (DOF, NC2…) en texte, comme sur l'aperçu.
 * - Icônes image : image liée dans le bloc (`icones/…png`).
 * - Légende : sous le plan, calque « LEGENDE ».
 */

export interface DxfImageRequest {
  /** Chemin dans l'archive, relatif au DXF. */
  path: string
  icon: PlanIcon
  color: string
  width: number
  height: number
}

export interface PlanDxfInput {
  title: string
  /** Taille du plan exporté, en pixels (= unités DXF). */
  width: number
  height: number
  markers: PlanMarker[]
  icons: Map<number, PlanIcon>
  /** Nom du système (calque) d'un repère. */
  layerName: (m: PlanMarker) => string
  /** Nom affiché sous le repère (ou null). */
  labelOf: (m: PlanMarker) => string | null
  equipmentName: (id: number | null) => string | null
  legend: LegendEntry[] | null
  /** Fichier du fond (null : sans fond). */
  background: string | null
  /** Taille naturelle d'une icône image (largeur / hauteur), pour son cadre. */
  imageRatio?: (icon: PlanIcon) => number
}

export interface PlanDxfResult {
  dxf: string
  /** Images d'icônes à joindre (le fond est fourni par l'appelant). */
  images: DxfImageRequest[]
  layers: string[]
  blocks: number
}

/** Nom de calque ou de bloc accepté par AutoCAD (sans < > / \ " : ; ? * | = `). */
export function dxfName(name: string, fallback = 'SANS_NOM'): string {
  const clean = name
    .replace(/[<>/\\":;?*|=`,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
  return clean || fallback
}

/** Couleur vraie DXF (code 420) : 0xRRGGBB. */
export function trueColor(hex: string | null | undefined, fallback = 0x111827): number {
  const rgb = hex ? parseHexColor(hex) : null
  return rgb ? (rgb[0] << 16) | (rgb[1] << 8) | rgb[2] : fallback
}

/** Garde la moitié basse (y SVG ≥ 12) d'un contour : seconde couleur des symboles (extincteurs). */
export function clipLowerHalf(ring: Pt[], cut = 12): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const ina = a[1] >= cut
    const inb = b[1] >= cut
    if (ina) out.push(a)
    if (ina !== inb) {
      const t = (cut - a[1]) / (b[1] - a[1])
      out.push([a[0] + t * (b[0] - a[0]), cut])
    }
  }
  return out.length > 2 ? out : []
}

// Le paquet écrit toujours 70 = 0 sur ATTDEF / ATTRIB : on ajoute la case « masqué ».
let patched = false
function patchAttributeFlags(): void {
  if (patched) return
  patched = true
  for (const cls of [Attdef, Attrib] as unknown as Array<{ prototype: { dxfyChild: (dx: unknown) => void } }>) {
    const original = cls.prototype.dxfyChild
    cls.prototype.dxfyChild = function (this: { invisible?: boolean }, dx: unknown) {
      const d = dx as { push: (code: number, value: unknown) => unknown }
      const push = d.push
      const invisible = this.invisible
      d.push = function (code: number, value: unknown) {
        return push.call(this, code, code === 70 ? (invisible ? 1 : 0) : value)
      }
      try {
        original.call(this, dx)
      } finally {
        d.push = push
      }
    }
  }
}

const ATTRIBUTES = ['NOM', 'EQUIPEMENT', 'SYSTEME', 'ICONE'] as const
/** Hauteur de capitale d'Arial, en part de la taille de police. */
const CAP = 0.716

export function planToDxf(o: PlanDxfInput): PlanDxfResult {
  patchAttributeFlags()
  const W = o.width
  const H = o.height
  const Y = (y: number) => H - y
  const d = new DxfWriter()
  d.setUnits(Units.Unitless)

  const layers: string[] = []
  const layer = (name: string, color = 7, flags = LayerFlags.None) => {
    const n = dxfName(name)
    if (!layers.includes(n)) {
      d.addLayer(n, color, 'CONTINUOUS', flags)
      layers.push(n)
    }
    return n
  }

  // Fond : image liée, verrouillée
  if (o.background) {
    const fond = layer('FOND', 8, LayerFlags.Locked)
    d.addImage(o.background, 'fond', point3d(0, 0, 0), W, H, W, 0, { layerName: fond })
  }

  // Blocs : un par icône, couleur et sens
  const images: DxfImageRequest[] = []
  const blocks = new Map<string, { name: string; flipByScale: boolean }>()
  const blockFor = (icon: PlanIcon | null, color: string, mirrored: boolean, withAttributes: boolean) => {
    const isImage = !!icon?.file_path
    const tint = isImage && isTintableIcon(icon!)
    const key = `${icon?.id ?? 0}|${isImage && !tint ? '' : color}|${!isImage && mirrored ? 'm' : ''}|${withAttributes ? 'a' : ''}`
    const known = blocks.get(key)
    if (known) return known
    const base = (icon ? `${icon.code || icon.name}` : 'REPERE')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .toUpperCase()
      .slice(0, 40)
    const name = `D4_${base || 'REPERE'}_${blocks.size + 1}`
    const b = d.addBlock(name)
    if (isImage) {
      // Image dans un cadre de 1 × 1, centrée ; le miroir passe par l'échelle de l'insertion
      const ratio = Math.max(0.05, o.imageRatio?.(icon!) ?? 1)
      const w = ratio >= 1 ? 1 : ratio
      const h = ratio >= 1 ? 1 / ratio : 1
      const px = 256
      const path = `icones/icone_${icon!.id}${tint ? `_${color.replace('#', '').toLowerCase()}` : ''}.png`
      if (!images.some((i) => i.path === path)) {
        images.push({ path, icon: icon!, color, width: Math.round(ratio >= 1 ? px : px * ratio), height: Math.round(ratio >= 1 ? px / ratio : px) })
      }
      const req = images.find((i) => i.path === path)!
      b.addImage(path, path.replace(/[/.]/g, '_'), point3d(-w / 2, -h / 2, 0), req.width, req.height, w, 0, { layerName: '0' })
    } else {
      const symbol = icon?.symbol ?? null
      const sign = mirrored ? -1 : 1
      const map = ([x, y]: Pt): Pt => [(sign * (x - 12)) / 26, -(y - 12) / 26]
      const rings = flattenPath(planSymbol(symbol).path)
      const hatch = (list: Pt[][], fill: string) => {
        const paths = new HatchBoundaryPaths()
        for (const r of list) if (r.length > 2) paths.addPolylineBoundary(new HatchPolylineBoundary(r.map(map).map(([x, y]) => vertex(x, y))))
        if (paths.length) b.addHatch(paths, pattern({ name: HatchPredefinedPatterns.SOLID }), { layerName: '0', trueColor: trueColor(fill) as unknown as string })
      }
      hatch(rings, color)
      if (icon?.secondary_color) hatch(rings.map((r) => clipLowerHalf(r)).filter((r) => r.length), icon.secondary_color)
      for (const r of rings) {
        b.addLWPolyline(
          r.map(map).map(([x, y]) => ({ point: { x, y } })),
          { flags: LWPolylineFlags.Closed, layerName: '0', trueColor: trueColor(color) as unknown as string },
        )
      }
      const code = icon?.code?.trim()
      if (code) {
        const fs = codeFontSize(code, symbol)
        b.addText(point3d(0, 0, 0), (fs * CAP) / 26, code, {
          layerName: '0',
          trueColor: trueColor(icon?.text_color ?? '#ffffff') as unknown as string,
          horizontalAlignment: TextHorizontalAlignment.Center,
          verticalAlignment: TextVerticalAlignment.Middle,
          secondAlignmentPoint: point3d(0, 0, 0),
        })
      }
    }
    if (withAttributes) {
      ATTRIBUTES.forEach((tag, i) => {
        const def = b.addAttdef(point3d(0, -0.6 - i * 0.3, 0), 0.25, tag, '', { layerName: '0' }) as unknown as { invisible?: boolean }
        def.invisible = tag !== 'NOM'
      })
    }
    const entry = { name, flipByScale: isImage }
    blocks.set(key, entry)
    return entry
  }

  // Repères
  for (const m of o.markers) {
    const icon = (m.icon_id !== null && o.icons.get(m.icon_id)) || null
    const color = markerColor(m, icon)
    const lay = layer(o.layerName(m))
    const block = blockFor(icon, color, !!m.mirrored, true)
    const s = m.size * W
    const cx = m.x * W
    const cy = m.y * H
    const ins = d.addInsert(block.name, point3d(cx, Y(cy), 0), {
      layerName: lay,
      rotationAngle: -m.rotation,
      scaleFactor: { x: block.flipByScale && m.mirrored ? -s : s, y: s, z: s },
    })
    const label = o.labelOf(m)
    const fontSize = Math.max(11, Math.round(s * 0.38))
    const values: Record<(typeof ATTRIBUTES)[number], string> = {
      NOM: label ?? '',
      EQUIPEMENT: o.equipmentName(m.equipment_id) ?? '',
      SYSTEME: o.layerName(m),
      ICONE: icon?.name ?? '',
    }
    ATTRIBUTES.forEach((tag, i) => {
      const at = point3d(cx, Y(cy + s / 2 + fontSize * 0.3 + i * fontSize * 1.2), 0)
      // Tous les ATTRIB, puis un seul SEQEND (le paquet en écrit un après chaque attribut)
      const a = d.modelSpace.addEntity(
        new Attrib(at, fontSize * CAP, tag, values[tag], {
          layerName: lay,
          trueColor: 0x111827 as unknown as string,
          horizontalAlignment: TextHorizontalAlignment.Center,
          verticalAlignment: TextVerticalAlignment.Top,
          secondAlignmentPoint: at,
        }),
      )
      a.ownerBlockRecord = ins.handle
      ;(a as unknown as { invisible?: boolean }).invisible = tag !== 'NOM' || !label
    })
    ins.attributesFollowFlag = 1
    d.modelSpace.addEntity(new SeqEnd()).ownerBlockRecord = ins.handle
  }

  // Légende, sous le plan
  const groups = o.legend?.length ? groupLegend(o.legend) : []
  if (groups.length) {
    const lay = layer('LEGENDE')
    const L = legendLayout(
      groups.map((g) => g.entries.length),
      W,
      legendScale(W),
    )
    const top = H
    const ink = { layerName: lay, trueColor: 0x111827 as unknown as string }
    const rect = (x: number, y: number, w: number, h: number) =>
      d.addLWPolyline(
        [
          { point: { x, y: Y(y) } },
          { point: { x: x + w, y: Y(y) } },
          { point: { x: x + w, y: Y(y + h) } },
          { point: { x, y: Y(y + h) } },
        ],
        { flags: LWPolylineFlags.Closed, ...ink },
      )
    const line = (x1: number, y1: number, x2: number, y2: number) => d.addLine(point3d(x1, Y(y1), 0), point3d(x2, Y(y2), 0), ink)
    const text = (x: number, y: number, size: number, value: string, align: 'left' | 'center' | 'right' = 'left') => {
      const h = { left: TextHorizontalAlignment.Left, center: TextHorizontalAlignment.Center, right: TextHorizontalAlignment.Right }[align]
      const p = point3d(x, Y(y), 0)
      d.addText(p, size * CAP, value, { ...ink, horizontalAlignment: h, verticalAlignment: TextVerticalAlignment.Middle, secondAlignmentPoint: p })
    }
    rect(0, top, W, L.height)
    text(L.padding, top + L.padding + L.rowHeight * 0.4, L.rowHeight * 0.75, o.title ? `LÉGENDE — ${o.title}` : 'LÉGENDE')
    groups.forEach((group, gi) => {
      const x = L.blocks[gi]!.x
      const y0 = top + L.blocks[gi]!.y
      const w = L.colWidth - (L.columns > 1 ? L.padding / 2 : 0)
      const qty = L.rowHeight * 1.6
      text(x, y0 + L.headerHeight / 2, L.rowHeight * 0.52, group.category.toUpperCase())
      text(x + w, y0 + L.headerHeight / 2, L.rowHeight * 0.52, 'QTÉ', 'right')
      const t0 = y0 + L.headerHeight
      const th = group.entries.length * L.rowHeight
      const iconCol = L.iconSize + L.padding / 2
      rect(x, t0, w, th)
      line(x + iconCol, t0, x + iconCol, t0 + th)
      line(x + w - qty, t0, x + w - qty, t0 + th)
      for (let i = 1; i < group.entries.length; i++) line(x, t0 + i * L.rowHeight, x + w, t0 + i * L.rowHeight)
      group.entries.forEach((entry, i) => {
        const cy = t0 + i * L.rowHeight + L.rowHeight / 2
        const blk = blockFor(entry.icon, entry.color, false, false)
        d.addInsert(blk.name, point3d(x + iconCol / 2, Y(cy), 0), { layerName: lay, scaleFactor: { x: L.iconSize, y: L.iconSize, z: L.iconSize } })
        text(x + iconCol + L.padding / 3, cy, L.rowHeight * 0.46, entry.name)
        text(x + w - qty / 2, cy, L.rowHeight * 0.46, String(entry.count), 'center')
      })
    })
  }

  return { dxf: d.stringify(), images, layers, blocks: blocks.size }
}
