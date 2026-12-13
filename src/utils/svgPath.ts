/**
 * Tracé SVG (attribut `d`) → contours fermés en points, courbes et arcs aplatis.
 * Sert à dessiner les symboles des plans hors du navigateur (export DXF).
 */
export type Pt = [number, number]

const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi

function tokens(d: string): Array<string | number> {
  const out: Array<string | number> = []
  const re = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(d))) out.push(m[1] ?? Number(m[2]))
  return out
}

function arcPoints(p0: Pt, rx: number, ry: number, phiDeg: number, large: number, sweep: number, p1: Pt, steps: number): Pt[] {
  // Paramétrage par les extrémités (SVG 1.1, annexe F.6)
  if (rx === 0 || ry === 0) return [p1]
  const phi = (phiDeg * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (p0[0] - p1[0]) / 2
  const dy = (p0[1] - p1[1]) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (lambda > 1) {
    rx *= Math.sqrt(lambda)
    ry *= Math.sqrt(lambda)
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den))
  const cx1 = (coef * rx * y1) / ry
  const cy1 = (-coef * ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (p0[0] + p1[0]) / 2
  const cy = sin * cx1 + cos * cy1 + (p0[1] + p1[1]) / 2
  const ang = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
    return a
  }
  const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && dt > 0) dt -= 2 * Math.PI
  if (sweep && dt < 0) dt += 2 * Math.PI
  const n = Math.max(4, Math.ceil((Math.abs(dt) / (2 * Math.PI)) * steps))
  const pts: Pt[] = []
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n
    const x = rx * Math.cos(t)
    const y = ry * Math.sin(t)
    pts.push([cos * x - sin * y + cx, sin * x + cos * y + cy])
  }
  return pts
}

function bezier(p0: Pt, c1: Pt, c2: Pt, p3: Pt, steps: number): Pt[] {
  const pts: Pt[] = []
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1],
    ])
  }
  return pts
}

/** Contours (fermés) d'un tracé SVG ; `steps` : points par courbe (et par tour complet d'arc ×2). */
export function flattenPath(d: string, steps = 12): Pt[][] {
  const t = tokens(d)
  const rings: Pt[][] = []
  let ring: Pt[] = []
  let cur: Pt = [0, 0]
  let start: Pt = [0, 0]
  let lastCtrl: Pt | null = null
  let cmd = ''
  let i = 0
  const num = () => t[i++] as number
  const close = () => {
    if (ring.length > 2) rings.push(ring)
    ring = []
  }
  while (i < t.length) {
    if (typeof t[i] === 'string') cmd = t[i++] as string
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    const ox = rel ? cur[0] : 0
    const oy = rel ? cur[1] : 0
    switch (C) {
      case 'M': {
        close()
        cur = [ox + num(), oy + num()]
        start = cur
        ring = [cur]
        cmd = rel ? 'l' : 'L'
        lastCtrl = null
        break
      }
      case 'L':
        cur = [ox + num(), oy + num()]
        ring.push(cur)
        lastCtrl = null
        break
      case 'H':
        cur = [(rel ? cur[0] : 0) + num(), cur[1]]
        ring.push(cur)
        lastCtrl = null
        break
      case 'V':
        cur = [cur[0], (rel ? cur[1] : 0) + num()]
        ring.push(cur)
        lastCtrl = null
        break
      case 'C': {
        const c1: Pt = [ox + num(), oy + num()]
        const c2: Pt = [ox + num(), oy + num()]
        const p: Pt = [ox + num(), oy + num()]
        ring.push(...bezier(cur, c1, c2, p, steps))
        lastCtrl = c2
        cur = p
        break
      }
      case 'S': {
        const c1: Pt = lastCtrl ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur
        const c2: Pt = [ox + num(), oy + num()]
        const p: Pt = [ox + num(), oy + num()]
        ring.push(...bezier(cur, c1, c2, p, steps))
        lastCtrl = c2
        cur = p
        break
      }
      case 'Q': {
        const q: Pt = [ox + num(), oy + num()]
        const p: Pt = [ox + num(), oy + num()]
        const c1: Pt = [cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1])]
        const c2: Pt = [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])]
        ring.push(...bezier(cur, c1, c2, p, steps))
        lastCtrl = q
        cur = p
        break
      }
      case 'A': {
        const rx = num()
        const ry = num()
        const rot = num()
        const large = num()
        const sweep = num()
        const p: Pt = [ox + num(), oy + num()]
        ring.push(...arcPoints(cur, rx, ry, rot, large, sweep, p, steps * 2))
        cur = p
        lastCtrl = null
        break
      }
      case 'Z':
        cur = start
        close()
        ring = [cur]
        lastCtrl = null
        break
      default:
        i++
    }
  }
  close()
  return rings
}

void NUM
