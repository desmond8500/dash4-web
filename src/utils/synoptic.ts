import { levelRank, type Equipment, type InstalledSystem, type Site, type SiteBuilding, type SiteLevel } from '@dash4/shared'
import { DEVICE_ICONS, type DeviceKind } from '@/utils/synopticIcons'

/**
 * Synoptique vertical imagé : un étage par bande, une vignette par genre d'appareil avec sa quantité, et les
 * liaisons entre les étages. Tout vient du chantier (niveaux, équipements) : le câblage, lui, n'est pas saisi
 * dans Dash4, les liaisons sont donc un tracé de principe (étoile ou boucle).
 */
export type LinkMode = 'star' | 'loop' | 'none'
export type SheetFormat = 'A4' | 'A3'
export type SystemFamily = 'video' | 'fire' | 'other'

export interface DeviceGroup { kind: DeviceKind; label: string; quantity: number }
export interface SynopticLevel { id: number; name: string; rank: number | null; groups: DeviceGroup[] }
export interface SynopticData {
  building: string
  system: string
  family: SystemFamily
  /** Du plus haut au plus bas. */
  levels: SynopticLevel[]
  /** Appareil central (enregistreur, centrale…) et son étage ; null si le chantier n'en a pas. */
  head: { level: number; kind: DeviceKind } | null
  count: number
  /** Appareils du bâtiment sans niveau : absents du dessin. */
  unplaced: number
}

const LABELS: Record<DeviceKind, string> = {
  nvr: 'NVR', server: 'Serveur', rack: 'Baie', switch: 'Switch', router: 'Routeur', ups: 'Onduleur', monitor: 'Écran',
  dome: 'Dôme', bullet: 'Caméra', ptz: 'PTZ', fisheye: 'Fisheye',
  panel: 'Centrale', smoke: 'Fumée', heat: 'Chaleur', callpoint: 'Déclencheur', siren: 'Sirène',
  controller: 'Contrôleur', reader: 'Lecteur', lock: 'Serrure', button: 'Bouton', keypad: 'Clavier', motion: 'Mouvement', contact: 'Contact',
  wifi: 'Borne Wi-Fi', socket: 'Prise RJ45', phone: 'Téléphone', intercom: 'Interphone', speaker: 'Enceinte', amplifier: 'Ampli', other: 'Autre',
}

/** Du plus précis au plus général : « Switch PoE pour caméras » est un switch, « Dôme PTZ » une PTZ. */
const RULES: Array<[RegExp, DeviceKind]> = [
  // Accessoires qui citent l'appareil qu'ils servent (support de caméra, câble de sirène…)
  [/^(support|cable|alimentation|boitier|coffret|connecteur|batterie|disque|licence|injecteur|goulotte|rail|bride|socle|kit)\b/, 'other'],
  [/\b(nvr|dvr|xvr|hvr)\b|enregistreur/, 'nvr'],
  [/\bswitchs?\b|\bswitches\b|commutateur/, 'switch'],
  [/onduleur|\bups\b/, 'ups'],
  [/interphone|visiophone|videophone|portier|platine de rue/, 'intercom'],
  [/point d.?acces|wi-?fi|\bap\b/, 'wifi'],
  [/routeur|router|pare-?feu|firewall|\bbox\b/, 'router'],
  [/\bbaie\b|\brack\b/, 'rack'],
  [/fish-?eye|360\s*°|panoramique/, 'fisheye'],
  [/\bptz\b|motorisee|speed ?dome/, 'ptz'],
  [/\bdomes?\b|turret|eyeball/, 'dome'],
  [/\btubes?\b|bullet|camera/, 'bullet'],
  [/fumee|\bdof\b|optique de detection|smoke/, 'smoke'],
  [/therm(o|ique)|chaleur|temperature|\bdt\b/, 'heat'],
  [/declencheur|bris de glace|\bdm\b/, 'callpoint'],
  [/sirene|diffuseur sonore|flash|avertisseur/, 'siren'],
  [/mouvement|\birp?\b|\bpir\b|infrarouge|volumetrique/, 'motion'],
  [/contact/, 'contact'],
  [/amplificateur|\bampli\b/, 'amplifier'],
  [/haut-?parleur|enceinte|projecteur de son|speaker/, 'speaker'],
  [/lecteur|badgeuse|biometri|pointeuse/, 'reader'],
  [/clavier/, 'keypad'],
  [/ventouse|serrure|gache|verrou/, 'lock'],
  [/bouton/, 'button'],
  [/controleur|\butl\b/, 'controller'],
  [/centrale|\bcdi\b|\becs\b/, 'panel'],
  [/telephone|poste ip|\bpabx\b|\bipbx\b/, 'phone'],
  [/ecran|moniteur|televis|\bpc\b|ordinateur|poste client/, 'monitor'],
  [/serveur|\bnas\b/, 'server'],
  [/prise|rj ?45/, 'socket'],
]

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, "'").trim()

export function deviceKind(e: Pick<Equipment, 'name' | 'type'> & { article?: { designation: string } | null }): DeviceKind {
  // Le nom d'abord : c'est lui que l'utilisateur soigne ; puis le type, puis l'article du stock
  for (const text of [e.name, e.type, e.article?.designation]) {
    if (!text) continue
    const t = plain(text)
    const rule = RULES.find(([re]) => re.test(t))
    if (rule && !(rule[1] === 'bullet' && !/\btubes?\b|bullet/.test(t) && refined(e))) return rule[1]
  }
  return 'other'
}
/** « Caméra 4 Mpx » de type « Dôme » : le type précise la forme. */
function refined(e: Pick<Equipment, 'name' | 'type'> & { article?: { designation: string } | null }): boolean {
  return /\bdomes?\b|turret|eyeball|\bptz\b|fish-?eye|360/.test(plain([e.type, e.article?.designation].filter(Boolean).join(' ')))
}

export function systemFamily(s: Pick<InstalledSystem, 'name' | 'system'>, kinds: DeviceKind[] = []): SystemFamily {
  const n = plain(`${s.system?.name ?? ''} ${s.name}`)
  if (/incendie|\bssi\b|\bfeu\b/.test(n)) return 'fire'
  if (/video|camera|cctv/.test(n)) return 'video'
  if (kinds.some((k) => k === 'smoke' || k === 'heat' || k === 'callpoint')) return 'fire'
  return kinds.some((k) => k === 'dome' || k === 'bullet' || k === 'ptz' || k === 'fisheye') ? 'video' : 'other'
}

/** Du plus haut au plus bas, comme le synoptique PDF : par leur nom si tous sont reconnus, sinon l'ordre du chantier. */
export function orderedLevels(levels: SiteLevel[]): SiteLevel[] {
  const ranked = levels.map((l) => ({ l, r: levelRank(l.name) }))
  if (ranked.every((x) => x.r !== null)) return ranked.sort((a, b) => b.r! - a.r!).map((x) => x.l)
  return [...levels].sort((a, b) => b.position - a.position || b.id - a.id)
}

const HEADS: DeviceKind[] = ['panel', 'nvr', 'controller', 'amplifier', 'server', 'rack']
/** Ordre des vignettes sur un étage : réseau, puis appareils, puis exploitation. */
const ORDER = Object.keys(LABELS) as DeviceKind[]
const rankOf = (k: DeviceKind) => (['monitor', 'router', 'ups', 'other'].includes(k) ? 100 : 0) + ORDER.indexOf(k)

/** Systèmes du bâtiment qui ont au moins un appareil : les seuls dont le synoptique dit quelque chose. */
export function synopticSystems(site: Site, building: SiteBuilding): InstalledSystem[] {
  return site.systems.filter((s) => active(s).some((e) => inBuilding(site, building, s, e)))
}
const active = (s: InstalledSystem) => (s.equipment ?? []).filter((e) => e.status.value !== 'removed' && !e.parent_id)
const levelOf = (b: SiteBuilding, e: Equipment) => b.levels.find((l) => l.id === e.level_id || (e.room_id !== null && l.rooms.some((r) => r.id === e.room_id)))
function inBuilding(site: Site, b: SiteBuilding, s: InstalledSystem, e: Equipment): boolean {
  if (e.level_id || e.room_id) return !!levelOf(b, e)
  return s.building_id === b.id || (s.building_id === null && site.buildings.length === 1)
}

export function synopticData(site: Site, building: SiteBuilding, system: InstalledSystem): SynopticData {
  const items = active(system).filter((e) => inBuilding(site, building, system, e))
  const levels: SynopticLevel[] = orderedLevels(building.levels).map((l) => {
    const groups = new Map<string, DeviceGroup>()
    for (const e of items.filter((x) => levelOf(building, x)?.id === l.id)) {
      const kind = deviceKind(e)
      const label = kind === 'other' ? (e.type?.trim() || e.name) : LABELS[kind]
      const key = `${kind}|${plain(label)}`
      const g = groups.get(key)
      if (g) g.quantity += e.quantity
      else groups.set(key, { kind, label, quantity: e.quantity })
    }
    return { id: l.id, name: l.name, rank: levelRank(l.name), groups: [...groups.values()].sort((a, b) => rankOf(a.kind) - rankOf(b.kind)) }
  })
  let head: SynopticData['head'] = null
  for (const kind of HEADS) {
    const at = levels.map((l, i) => ({ i, rank: Math.abs(l.rank ?? 0), has: l.groups.some((g) => g.kind === kind) })).filter((x) => x.has)
    // Plusieurs centrales : celle qui est la plus proche du rez-de-chaussée
    if (at.length) {
      head = { level: at.sort((a, b) => a.rank - b.rank)[0]!.i, kind }
      break
    }
  }
  const sum = (list: Equipment[]) => list.reduce((n, e) => n + e.quantity, 0)
  return {
    building: building.name,
    system: system.name,
    family: systemFamily(system, levels.flatMap((l) => l.groups.map((g) => g.kind))),
    levels,
    head,
    count: sum(items),
    unplaced: sum(items.filter((e) => !levelOf(building, e))),
  }
}

export interface SynopticSheet {
  project: string
  date: string
  revision: string
  format: SheetFormat
  links: LinkMode
  /** Nom des deux liaisons dans la légende (« Fibre optique », « Cat 6 »…). */
  mainLabel: string
  floorLabel: string
}

export const defaultLinks = (family: SystemFamily): LinkMode => (family === 'fire' ? 'loop' : 'star')
/** Noms neutres : la nature des câbles n'est pas connue de Dash4. */
export function defaultLinkLabels(family: SystemFamily, links: LinkMode): { main: string; floor: string } {
  if (family === 'fire' && links === 'loop') return { main: 'Ligne des sirènes', floor: 'Boucle de détection' }
  return { main: 'Liaison entre étages', floor: "Liaison d'étage" }
}

type Pt = [number, number]
const TW = 108
const TH = 58
const ROW_MIN = 86
const ROW_MAX = 130
const FRAME = 24
const PAD = 38
const TAB = 92
const CART = 118

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
/** Texte coupé à la largeur donnée (largeur moyenne d'un caractère : 0,58 em). */
export function fit(text: string, width: number, size: number): string {
  const max = Math.max(1, Math.floor(width / (size * 0.58)))
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`
}
function text(x: number, y: number, s: string, size: number, o: { bold?: boolean; color?: string; anchor?: 'middle'; width?: number } = {}): string {
  return `<text x="${x}" y="${y}" font-size="${size}"${o.bold ? ' font-weight="700"' : ''} fill="${o.color ?? '#14211b'}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}>${esc(o.width ? fit(s, o.width, size) : s)}</text>`
}
/** Ligne brisée à coins arrondis ; les points confondus ou alignés sont ignorés. */
export function roundedPath(points: Pt[], radius = 6): string {
  const p = points.filter((q, i) => !i || q[0] !== points[i - 1]![0] || q[1] !== points[i - 1]![1])
  if (p.length < 2) return ''
  let d = `M${p[0]![0]} ${p[0]![1]}`
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1]!, p[i]!, p[i + 1]!]
    const toward = (from: Pt, to: Pt): Pt => {
      const len = Math.hypot(to[0] - from[0], to[1] - from[1])
      const k = Math.min(radius, len / 2) / len
      return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
    }
    const [s, e] = [toward(b, a), toward(b, c)]
    d += ` L${s[0]} ${s[1]} Q${b[0]} ${b[1]} ${e[0]} ${e[1]}`
  }
  const last = p[p.length - 1]!
  return `${d} L${last[0]} ${last[1]}`
}

/** Feuille complète en SVG autonome (cadre, étages, vignettes, liaisons, cartouche), au rapport A4 / A3. */
export function synopticSvg(data: SynopticData, sheet: SynopticSheet): { svg: string; width: number; height: number; landscape: boolean } {
  const { levels, head } = data
  const n = Math.max(1, levels.length)
  const loop = sheet.links === 'loop' && !!head
  const main = loop ? '#d97706' : '#c9a227'
  const floor = loop || data.family === 'fire' ? '#c62828' : '#1a7c4a'

  // Première colonne : l'appareil central à son étage, ailleurs le switch (étoile) ou les sirènes (boucle)
  const lead = levels.map((l, i) => {
    if (head && i === head.level) return l.groups.find((g) => g.kind === head.kind)
    return l.groups.find((g) => g.kind === (loop ? 'siren' : 'switch'))
  })
  const devices = levels.map((l, i) => {
    const rest = l.groups.filter((g) => g !== lead[i])
    // En boucle, les sirènes de l'étage de la centrale ont leur propre ligne : placées après les détecteurs
    return loop ? [...rest.filter((g) => g.kind !== 'siren'), ...rest.filter((g) => g.kind === 'siren')] : rest
  })
  const above = head ? head.level : 0
  const below = head ? levels.length - 1 - head.level : 0
  const inLoop = (i: number) => (loop ? devices[i]!.filter((g) => g.kind !== 'siren').length : devices[i]!.length)
  const cols = Math.max(1, ...devices.map((_, i) => inLoop(i)))
  // Sirènes de l'étage de la centrale : à droite de la boucle, pour ne pas la croiser
  const aside = loop ? devices[head.level]!.length - inLoop(head.level) : 0
  const step = Math.max(above, below) > 16 ? 5 : 8
  const channel = Math.max(24, Math.max(above, below) * step + 20)
  const needed = PAD * 2 + TAB + channel + TW + 62 + cols * TW + (cols - 1) * 24 + 52 + aside * (TW + 18)
  const tall = PAD * 2 + n * ROW_MIN + CART + 12

  // Orientation qui agrandit le plus le dessin sur la feuille
  const ratio = Math.SQRT2
  const portrait = Math.max(needed, tall / ratio)
  const wide = Math.max(needed, tall * ratio)
  const landscape = wide / ratio < portrait
  const W = Math.round(landscape ? wide : portrait)
  const H = Math.round(landscape ? W / ratio : W * ratio)

  const row = Math.min(ROW_MAX, Math.floor((H - PAD * 2 - CART - 12) / n))
  const left = PAD
  const right = W - PAD
  const top = PAD
  const x0 = left + TAB + channel
  const free = right - 52 - aside * (TW + 18) - (x0 + TW + 62)
  const gap = cols > 1 ? Math.min(70, (free - cols * TW) / (cols - 1)) : 0
  const x = (k: number) => Math.round(x0 + TW + 62 + k * (TW + gap))
  const xAside = (k: number) => x(cols - 1) + TW + 46 + k * (TW + 18)
  const place = (i: number, k: number) => (k < inLoop(i) ? x(k) : xAside(k - inLoop(i)))
  const tileTop = (i: number) => top + i * row + Math.round((row - TH) / 2) + 3
  const yc = (i: number) => tileTop(i) + TH / 2
  const bus = (i: number) => tileTop(i) - 8

  const bg: string[] = []
  const links: string[] = []
  const tiles: string[] = []
  const path = (pts: Pt[], color: string) => links.push(`<path d="${roundedPath(pts)}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)
  const tile = (tx: number, i: number, g: DeviceGroup) => {
    const ty = tileTop(i)
    const q = ` x${g.quantity}`
    const name = fit(g.label, TW - 8 - q.length * 7, 12)
    tiles.push(
      `<g><rect x="${tx}" y="${ty}" width="${TW}" height="${TH}" rx="4" fill="#ffffff" stroke="#14211b" stroke-width="1.5"/>` +
        `<svg x="${tx + (TW - 51) / 2}" y="${ty + 4}" width="51" height="34" viewBox="0 0 48 32">${DEVICE_ICONS[g.kind]}</svg>` +
        `<text x="${tx + TW / 2}" y="${ty + 52}" font-size="12" text-anchor="middle" fill="#14211b" font-weight="600">${esc(name)}<tspan font-weight="700" fill="#146a3f">${q}</tspan></text></g>`,
    )
  }

  levels.forEach((l, i) => {
    const y = top + i * row
    const under = l.rank !== null && l.rank < 0
    bg.push(`<rect x="${left}" y="${y}" width="${right - left}" height="${row}" fill="${head?.level === i ? '#e3eee7' : under ? '#efede8' : '#ffffff'}" stroke="#14211b" stroke-width="1.5"/>`)
    tiles.push(`<path d="M${left} ${y + row - 24}h${TAB - 14}a6 6 0 0 1 6 6v18H${left}z" fill="#0d3f2a"/>${text(left + (TAB - 8) / 2, y + row - 8, l.name, 12, { bold: true, color: '#ffffff', anchor: 'middle', width: TAB - 16 })}`)
    if (lead[i]) tile(x0, i, lead[i]!)
    devices[i]!.forEach((g, k) => tile(place(i, k), i, g))
  })

  /** Départs d'un étage : un tronc au-dessus des vignettes, une descente sur chacune. */
  const branches = (i: number, from: number, to: number, start: Pt, color: string) => {
    if (to < from) return
    path([start, [x0 + TW + 38, start[1]], [x0 + TW + 38, bus(i)], [place(i, to) + TW / 2, bus(i)], [place(i, to) + TW / 2, tileTop(i)]], color)
    for (let k = from; k < to; k++) path([[place(i, k) + TW / 2, bus(i)], [place(i, k) + TW / 2, tileTop(i)]], color)
  }
  /** Montantes de l'appareil central vers chaque étage voulu, la plus lointaine à gauche. */
  const risers = (wanted: (i: number) => boolean, end: (i: number) => number) => {
    if (!head) return
    const list = [...levels.keys()].filter((i) => i !== head.level && wanted(i))
    for (const side of [list.filter((i) => i < head.level).reverse(), list.filter((i) => i > head.level)]) {
      side.forEach((i, k) => {
        const rx = x0 - 20 - k * step
        path([[x0, yc(head.level)], [rx, yc(head.level)], [rx, yc(i)], [end(i), yc(i)]], main)
      })
    }
  }

  if (sheet.links === 'star' || (sheet.links === 'loop' && !head)) {
    risers((i) => !!lead[i] || devices[i]!.length > 0, () => x0)
    levels.forEach((_, i) => {
      const d = devices[i]!
      // Sans appareil central ni switch à l'étage : rien à relier
      if (d.length && (head || lead[i])) branches(i, 0, d.length - 1, [lead[i] ? x0 + TW : x0, yc(i)], floor)
    })
  } else if (loop && head) {
    risers((i) => !!lead[i], () => x0)
    const h = head.level
    branches(h, inLoop(h), devices[h]!.length - 1, [x0 + TW, yc(h) - 12], main)

    const xl = x(0) - 22
    const xr = Math.max(...levels.map((_, i) => (inLoop(i) ? x(inLoop(i) - 1) + TW : 0))) + 14
    const xo = xr + 14
    const up = [...levels.keys()].filter((i) => i < h && inLoop(i)).reverse()
    const down = [...levels.keys()].filter((i) => i > h && inLoop(i)).reverse()
    if (up.length || down.length || inLoop(h)) {
      const pts: Pt[] = [[x0 + TW, yc(h)]]
      let side = 'l' as 'l' | 'r'
      let last = h
      const cross = (i: number) => {
        pts.push([side === 'l' ? xl : xr, yc(i)])
        side = side === 'l' ? 'r' : 'l'
        pts.push([side === 'l' ? xl : xr, yc(i)])
        last = i
      }
      if (inLoop(h)) cross(h)
      else pts.push([xl, yc(h)])
      up.forEach(cross)
      const foot = (i: number) => tileTop(i) + TH + 6
      if (down.length || side === 'r') {
        // Retour par la droite, d'où que l'on sorte du dernier étage
        if (side === 'l') pts.push([xl, bus(last)], [xo, bus(last)])
        else pts.push([xo, yc(last)])
        if (down.length) {
          const first = down[0]!
          // Le dernier étage doit ressortir à gauche, côté centrale
          side = down.length % 2 ? 'r' : 'l'
          if (side === 'r') pts.push([xo, yc(first)])
          else pts.push([xo, foot(first)], [xl, foot(first)])
          down.forEach(cross)
        } else {
          pts.push([xo, foot(h)], [xl, foot(h)])
        }
        pts.push([xl, yc(h) + 14], [x0 + TW, yc(h) + 14])
      } else {
        // Boucle sortie à gauche sans sous-sol : retour par la droite
        pts.push([xl, bus(last)], [xo, bus(last)], [xo, foot(h)], [xl, foot(h)], [xl, yc(h) + 14], [x0 + TW, yc(h) + 14])
      }
      path(pts, floor)
    }
  }

  // Cartouche
  const cy = H - PAD - CART
  const w3 = 190
  const w1 = Math.round((right - left - w3 - 20) * 0.42)
  const w2 = right - left - w3 - 20 - w1
  const cell = (cx: number, w: number, body: string) => `<rect x="${cx}" y="${cy}" width="${w}" height="${CART}" fill="#ffffff" stroke="#14211b" stroke-width="1.5"/>${body}`
  const title = (cx: number, s: string) => text(cx, cy + 24, s, 13, { bold: true, color: '#146a3f' })
  const c2 = left + w1 + 10
  const c3 = right - w3
  const legend = sheet.links === 'none' || !links.length ? '' : [[main, sheet.mainLabel], [floor, sheet.floorLabel]]
    .map(([color, label], k) => `<path d="M${c2 + 14} ${cy + 73 + k * 21}h34" stroke="${color}" stroke-width="3"/>${text(c2 + 58, cy + 77 + k * 21, label!, 13, { width: w2 - 72 })}`).join('')
  const cartouche =
    cell(left, w1, title(left + 14, 'Projet') + text(left + 14, cy + 47, sheet.project, 15, { bold: true, width: w1 - 28 }) + text(left + 14, cy + 70, data.building, 13, { width: w1 - 28 })) +
    cell(c2, w2, title(c2 + 14, 'Synoptique') + text(c2 + 14, cy + 47, data.system, 15, { bold: true, width: w2 - 28 }) + legend) +
    cell(c3, w3, [['Format', sheet.format], ['Date', sheet.date], ['Indice', sheet.revision || '—']]
      .map(([k, v], i) => text(c3 + 14, cy + 30 + i * 32, k!, 13, { bold: true, color: '#146a3f' }) + text(c3 + 78, cy + 30 + i * 32, v!, 14, { bold: true, width: w3 - 88 })).join(''))

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Montserrat, 'Segoe UI', Arial, sans-serif">` +
    `<title>${esc(`Synoptique ${data.system} — ${data.building}`)}</title><rect width="${W}" height="${H}" fill="#ffffff"/>` +
    `<rect x="${FRAME}" y="${FRAME}" width="${W - FRAME * 2}" height="${H - FRAME * 2}" fill="none" stroke="#14211b" stroke-width="2"/>` +
    bg.join('') + `<g id="links">${links.join('')}</g>` + tiles.join('') + cartouche + '</svg>'
  return { svg, width: W, height: H, landscape }
}

/** Le dessin en mots, pour un lecteur d'écran. */
export function synopticSummary(data: SynopticData): string {
  return data.levels.map((l) => `${l.name} : ${l.groups.length ? l.groups.map((g) => `${g.quantity} ${g.label}`).join(', ') : 'aucun appareil'}`).join(' ; ')
}

export function svgBlob(svg: string): Blob {
  return new Blob([svg], { type: 'image/svg+xml' })
}

/** Image PNG de la feuille, environ 200 points par pouce. */
export async function svgToPng(svg: string, width: number, height: number, format: SheetFormat): Promise<Blob> {
  const url = URL.createObjectURL(svgBlob(svg))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = (format === 'A3' ? 3307 : 2339) / Math.max(width, height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("L'image n'a pas pu être créée."))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
