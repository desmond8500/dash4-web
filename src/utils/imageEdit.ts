/**
 * Calculs de l'éditeur d'image (sans DOM, testables) : recadrage, rotation, taille de sortie,
 * détection des marges unies autour d'une photo produit.
 */

/** Rectangle en fractions de l'image (0 à 1). */
export interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

export const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 }
/** Plus petit recadrage accepté (5 % de chaque côté), pour éviter un rectangle vide. */
const MIN_CROP = 0.05

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Taille de l'image après rotation par quarts de tour. */
export function rotatedSize(width: number, height: number, quarterTurns: number): { width: number; height: number } {
  return ((quarterTurns % 4) + 4) % 2 === 1 ? { width: height, height: width } : { width, height }
}

/** Remet un rectangle dans l'image, avec une taille minimale. */
export function clampCrop(rect: CropRect): CropRect {
  const w = clamp(rect.w, MIN_CROP, 1)
  const h = clamp(rect.h, MIN_CROP, 1)
  return { x: clamp(rect.x, 0, 1 - w), y: clamp(rect.y, 0, 1 - h), w, h }
}

/** Rectangle tracé entre deux points (fractions), dans n'importe quel sens. */
export function rectFromPoints(ax: number, ay: number, bx: number, by: number): CropRect {
  const x1 = clamp(Math.min(ax, bx), 0, 1)
  const y1 = clamp(Math.min(ay, by), 0, 1)
  const x2 = clamp(Math.max(ax, bx), 0, 1)
  const y2 = clamp(Math.max(ay, by), 0, 1)
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

/**
 * Plus grand carré centré dans le rectangle donné, pour une image de `width` × `height` pixels
 * (le carré est en pixels, donc ses fractions diffèrent si l'image n'est pas carrée).
 */
export function squareCrop(width: number, height: number, within: CropRect = FULL_CROP): CropRect {
  const pw = within.w * width
  const ph = within.h * height
  const side = Math.min(pw, ph)
  const w = side / width
  const h = side / height
  return { x: within.x + (within.w - w) / 2, y: within.y + (within.h - h) / 2, w, h }
}

/** Rectangle en pixels (entiers, au moins 1 px) à partir d'un rectangle en fractions. */
export function cropPixels(rect: CropRect, width: number, height: number): { sx: number; sy: number; sw: number; sh: number } {
  const sx = Math.round(rect.x * width)
  const sy = Math.round(rect.y * height)
  return {
    sx,
    sy,
    sw: Math.max(1, Math.min(width - sx, Math.round(rect.w * width))),
    sh: Math.max(1, Math.min(height - sy, Math.round(rect.h * height))),
  }
}

/** Taille de sortie : le plus grand côté ramené à `maxSide`, proportions gardées, jamais agrandie. */
export function fitSize(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * Cadre du sujet d'une photo produit : ce qui n'est ni transparent ni proche de la couleur du coin
 * en haut à gauche (fond blanc, gris…). Renvoie une marge de `margin` (fraction) autour du sujet,
 * ou le cadre complet si l'image est unie.
 */
export function trimBounds(data: Uint8ClampedArray, width: number, height: number, tolerance = 24, margin = 0.02): CropRect {
  const bg = [data[0] ?? 255, data[1] ?? 255, data[2] ?? 255]
  const isBackground = (i: number) => {
    const a = data[i + 3] ?? 255
    if (a < 16) return true
    return (
      Math.abs((data[i] ?? 0) - (bg[0] ?? 0)) <= tolerance &&
      Math.abs((data[i + 1] ?? 0) - (bg[1] ?? 0)) <= tolerance &&
      Math.abs((data[i + 2] ?? 0) - (bg[2] ?? 0)) <= tolerance
    )
  }
  let top = height
  let left = width
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isBackground((y * width + x) * 4)) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < 0) return { ...FULL_CROP }
  const mx = margin * width
  const my = margin * height
  return rectFromPoints((left - mx) / width, (top - my) / height, (right + 1 + mx) / width, (bottom + 1 + my) / height)
}

/** Filtre CSS/canvas pour la luminosité et le contraste (100 = inchangé). */
export function adjustmentFilter(brightness: number, contrast: number): string {
  return brightness === 100 && contrast === 100 ? 'none' : `brightness(${brightness}%) contrast(${contrast}%)`
}

/** Couleurs proposées pour le contour (noir, blanc, gris, vert et or TYTO). */
export const BORDER_COLORS = ['#000000', '#ffffff', '#9ca3af', '#146a3f', '#c9a227'] as const

/** Épaisseur de contour réellement dessinée : entière, ≥ 0, au plus le quart du plus petit côté. */
export function clampBorder(thickness: number, width: number, height: number): number {
  if (!Number.isFinite(thickness) || thickness <= 0) return 0
  return Math.min(Math.round(thickness), Math.floor(Math.min(width, height) / 4))
}

/** Trace un contour plein de `thickness` px à l'intérieur des bords de l'image (sa taille ne change pas). */
export function drawBorder(ctx: CanvasRenderingContext2D, width: number, height: number, thickness: number, color: string): void {
  const t = clampBorder(thickness, width, height)
  if (!t) return
  ctx.save()
  ctx.fillStyle = color
  ctx.fillRect(0, 0, width, t)
  ctx.fillRect(0, height - t, width, t)
  ctx.fillRect(0, t, t, height - 2 * t)
  ctx.fillRect(width - t, t, t, height - 2 * t)
  ctx.restore()
}
