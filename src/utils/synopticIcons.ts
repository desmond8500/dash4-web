/**
 * Dessins du synoptique imagé (48 × 32), un par genre d'appareil. Dessins propres à Dash4, sans image externe :
 * ils s'impriment nets et passent dans un SVG autonome.
 */
export type DeviceKind =
  | 'nvr' | 'server' | 'rack' | 'switch' | 'router' | 'ups' | 'monitor'
  | 'dome' | 'bullet' | 'ptz' | 'fisheye'
  | 'panel' | 'smoke' | 'heat' | 'callpoint' | 'siren'
  | 'controller' | 'reader' | 'lock' | 'button' | 'keypad' | 'motion' | 'contact'
  | 'wifi' | 'socket' | 'phone' | 'intercom' | 'speaker' | 'amplifier' | 'other'

const INK = '#14211b'
const LIGHT = '#eef2f0'
const GREY = '#c8d0cc'
const GREEN = '#1a7c4a'
const GLOW = '#4bb37a'
const RED = '#c62828'
const GOLD = '#f0cf5a'
const S = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"`

const lens = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="${GLOW}"/>`
const box = (x: number, y: number, w: number, h: number, fill: string, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${S}/>`
const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const line = (d: string, color = INK, w = 1.6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const tower = (body: string) =>
  box(11, 0.7, 26, 30.6, body) + [3, 12, 21].map((y) => `<rect x="14" y="${y}" width="20" height="7" rx="1" fill="${LIGHT}"/>${line(`M17 ${y + 3.5}h9`)}${dot(31, y + 3.5, 1.5, GREEN)}`).join('')
const detector = (mark: string) =>
  box(9, 5, 30, 6, GREY) + `<path d="M12 11h24l-4 11H16z" fill="${LIGHT}" ${S}/>` + mark

export const DEVICE_ICONS: Record<DeviceKind, string> = {
  nvr: tower('#0d3f2a'),
  server: tower('#33413a'),
  rack: tower('#0d3f2a'),
  switch: box(2, 9, 44, 15, GREEN) + [6, 13, 20, 27].map((x) => `<rect x="${x}" y="13" width="5" height="6" fill="#ffffff"/>`).join('') + dot(37, 16, 1.8, GOLD) + dot(42, 16, 1.8, GOLD),
  router: line('M12 16V4M36 16V4') + box(5, 15, 38, 12, LIGHT) + dot(12, 21, 1.7, GREEN) + dot(18, 21, 1.7, GREEN) + dot(24, 21, 1.7, GOLD),
  ups: box(13, 1, 22, 30, '#33413a') + `<path d="M26 5l-8 12h5l-2 10 9-13h-6z" fill="${GOLD}"/>`,
  monitor: box(5, 1, 38, 23, INK) + `<rect x="8" y="4" width="15" height="8" fill="${GLOW}"/><rect x="25" y="4" width="15" height="8" fill="${GREY}"/><rect x="8" y="14" width="15" height="7" fill="${GREY}"/><rect x="25" y="14" width="15" height="7" fill="${GLOW}"/>` + `<path d="M21 24h6v4h5v3H16v-3h5z" fill="${GREY}" ${S}/>`,
  dome: box(9, 5, 30, 7, GREY, 1) + `<path d="M12 12h24c0 9-5 15-12 15s-12-6-12-15z" fill="${LIGHT}" ${S}/>` + lens(24, 17, 5.5),
  bullet: `<path d="M5 16h4v13H5zM9 21h8l4-5h5l-6 9H9z" fill="${GREY}" ${S}/><path d="M10 5l29 4-1 10-29-4z" fill="${LIGHT}" ${S}/><path d="M36 7l7 1-1.300 13-7-1z" fill="${INK}" ${S}/>` + line('M40 11.500l-.5 5', GLOW, 2.6),
  ptz: box(19, 0.7, 10, 6, GREY, 1) + box(13, 6, 22, 9, LIGHT) + `<circle cx="24" cy="20" r="10.500" fill="${LIGHT}" ${S}/>` + lens(24, 21, 6),
  fisheye: `<circle cx="24" cy="16" r="14" fill="${GREY}" ${S}/><circle cx="24" cy="16" r="10.500" fill="${LIGHT}" ${S}/>` + lens(24, 16, 7),
  panel: box(9, 1, 30, 30, RED) + `<rect x="13" y="5" width="22" height="8" fill="${LIGHT}"/>` + [16, 24, 32].map((x) => dot(x, 18, 2, GOLD) + dot(x, 25, 2, LIGHT)).join(''),
  smoke: detector(line('M20 27c-2-2 2-3 0-5M28 27c-2-2 2-3 0-5M24 30c-2-2 2-3 0-5', '#6f7b75') + dot(24, 15, 2.2, RED)),
  heat: detector(`<path d="M24 20c4 4 4 5 4 7a4 4 0 0 1-8 0c0-2 2-3 4-7z" fill="${RED}"/>` + dot(24, 15, 2.2, RED)),
  callpoint: box(10, 2, 28, 28, RED) + box(15, 7, 18, 18, LIGHT, 1) + dot(24, 16, 4.5, INK),
  siren: box(6, 9, 9, 14, GREY) + `<path d="M15 12l14-8v24l-14-8z" fill="${RED}" ${S}/>` + line('M34 10c3 3 3 9 0 12M39 6c5 5 5 15 0 20', RED, 2),
  controller: box(9, 1, 30, 30, GREEN) + `<rect x="13" y="5" width="22" height="12" fill="${LIGHT}"/>` + [15, 21, 27, 33].map((x) => dot(x, 24, 1.8, GOLD)).join('') + line('M16 11h16'),
  reader: box(15, 1, 18, 30, INK, 4) + line('M20 13c2-3 6-3 8 0M22 17c1-1.500 3-1.500 4 0', GLOW, 1.8) + dot(24, 24, 1.8, GLOW),
  lock: line('M17 15V9a7 7 0 0 1 14 0v6', INK, 3) + box(12, 14, 24, 16, GOLD) + dot(24, 21, 2.6, INK) + line('M24 22v4', INK, 2),
  button: box(12, 2, 24, 28, LIGHT) + `<circle cx="24" cy="16" r="7.500" fill="${GREEN}" ${S}/>`,
  keypad: box(13, 1, 22, 30, '#33413a') + `<rect x="17" y="4" width="14" height="6" fill="${GLOW}"/>` + [15, 20, 25].flatMap((y) => [19, 24, 29].map((x) => dot(x, y, 1.6, LIGHT))).join(''),
  motion: `<path d="M16 2h16v18c0 6-3 9-8 9s-8-3-8-9z" fill="${LIGHT}" ${S}/><path d="M19 11h10v5c0 4-2 6-5 6s-5-2-5-6z" fill="${GREY}" ${S}/>` + dot(24, 6.5, 1.6, RED) + line('M10 12c-2 4-2 7 0 11M38 12c2 4 2 7 0 11', RED, 1.8),
  contact: box(11, 3, 10, 26, LIGHT) + box(26, 3, 7, 26, GREY) + dot(16, 9, 1.8, RED),
  wifi: `<ellipse cx="24" cy="23" rx="15" ry="6" fill="${LIGHT}" ${S}/>` + dot(24, 23, 2, GREEN) + line('M18 13c3-3 9-3 12 0M14 8c6-6 14-6 20 0', GREEN, 2.2),
  socket: box(10, 2, 28, 28, LIGHT) + `<path d="M17 11h14v11h-4v3h-6v-3h-4z" fill="${INK}"/>`,
  phone: box(8, 6, 32, 24, '#33413a') + `<rect x="21" y="10" width="15" height="7" fill="${GLOW}"/>` + [22, 28, 34].map((x) => dot(x, 21, 1.5, LIGHT) + dot(x, 26, 1.5, LIGHT)).join('') + box(11, 3, 6, 25, GREY, 3),
  intercom: box(14, 1, 20, 30, GREY, 3) + lens(24, 8, 3.8) + line('M20 16h8M20 19h8') + dot(24, 25, 2.4, GREEN),
  speaker: box(12, 1, 24, 30, '#33413a') + `<circle cx="24" cy="10" r="4" fill="${GREY}"/><circle cx="24" cy="21.500" r="6.500" fill="${GREY}"/>` + dot(24, 21.5, 2.4, INK) + dot(24, 10, 1.4, INK),
  amplifier: box(3, 7, 42, 18, '#33413a') + `<circle cx="13" cy="16" r="5" fill="${GREY}"/>` + line('M13 16l3-3') + dot(26, 13, 1.7, GLOW) + dot(32, 13, 1.7, GLOW) + dot(38, 13, 1.7, GOLD) + line('M25 20h14', GREY),
  other: box(9, 4, 30, 24, LIGHT) + line('M15 12h18M15 17h18M15 22h10', '#6f7b75'),
}
