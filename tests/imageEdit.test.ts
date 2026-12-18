import { describe, expect, it } from 'vitest'
import { adjustmentFilter, clampBorder, clampCrop, cropPixels, drawBorder, fitSize, rectFromPoints, rotatedSize, squareCrop, trimBounds } from '../src/utils/imageEdit'

describe("éditeur d'image", () => {
  it('inverse largeur et hauteur sur un quart de tour', () => {
    expect(rotatedSize(800, 600, 1)).toEqual({ width: 600, height: 800 })
    expect(rotatedSize(800, 600, 2)).toEqual({ width: 800, height: 600 })
    expect(rotatedSize(800, 600, -1)).toEqual({ width: 600, height: 800 })
  })

  it('trace et borne un recadrage', () => {
    expect(rectFromPoints(0.8, 0.9, 0.2, 0.1)).toEqual({ x: 0.2, y: 0.1, w: 0.6000000000000001, h: 0.8 })
    expect(rectFromPoints(-0.5, 0.5, 0.5, 2)).toEqual({ x: 0, y: 0.5, w: 0.5, h: 0.5 })
    expect(clampCrop({ x: 0.9, y: 0.9, w: 0.5, h: 0.01 })).toEqual({ x: 0.5, y: 0.9, w: 0.5, h: 0.05 })
  })

  it('propose le plus grand carré centré', () => {
    const sq = squareCrop(800, 400)
    expect(sq.w * 800).toBeCloseTo(400)
    expect(sq.h * 400).toBeCloseTo(400)
    expect(sq.x).toBeCloseTo(0.25)
    expect(sq.y).toBe(0)
  })

  it('convertit en pixels et réduit la taille de sortie sans agrandir', () => {
    expect(cropPixels({ x: 0.25, y: 0, w: 0.5, h: 1 }, 800, 400)).toEqual({ sx: 200, sy: 0, sw: 400, sh: 400 })
    expect(fitSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitSize(500, 300, 1600)).toEqual({ width: 500, height: 300 })
  })

  it('trouve le produit au milieu d\'un fond blanc', () => {
    const w = 10
    const h = 10
    const data = new Uint8ClampedArray(w * h * 4).fill(255)
    // Produit gris foncé de (3,2) à (6,7)
    for (let y = 2; y <= 7; y++) {
      for (let x = 3; x <= 6; x++) {
        const i = (y * w + x) * 4
        data[i] = 40
        data[i + 1] = 40
        data[i + 2] = 40
      }
    }
    const r = trimBounds(data, w, h, 24, 0)
    expect(r.x).toBeCloseTo(0.3)
    expect(r.y).toBeCloseTo(0.2)
    expect(r.w).toBeCloseTo(0.4)
    expect(r.h).toBeCloseTo(0.6)
    // Image unie : cadre complet
    expect(trimBounds(new Uint8ClampedArray(16).fill(255), 2, 2)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })

  it('compose le filtre de luminosité et de contraste', () => {
    expect(adjustmentFilter(100, 100)).toBe('none')
    expect(adjustmentFilter(110, 95)).toBe('brightness(110%) contrast(95%)')
  })
})

describe("contour de l'image", () => {
  it("borne l'épaisseur du contour", () => {
    expect(clampBorder(0, 800, 600)).toBe(0)
    expect(clampBorder(-3, 800, 600)).toBe(0)
    expect(clampBorder(Number.NaN, 800, 600)).toBe(0)
    expect(clampBorder(12.4, 800, 600)).toBe(12)
    expect(clampBorder(40, 100, 60)).toBe(15)
  })

  it('dessine les quatre bandes à l’intérieur des bords', () => {
    const rects: number[][] = []
    const ctx = { save() {}, restore() {}, fillStyle: '', fillRect: (...a: number[]) => rects.push(a) } as unknown as CanvasRenderingContext2D
    drawBorder(ctx, 200, 100, 10, '#000000')
    expect(rects).toEqual([
      [0, 0, 200, 10],
      [0, 90, 200, 10],
      [0, 10, 10, 80],
      [190, 10, 10, 80],
    ])
    rects.length = 0
    drawBorder(ctx, 200, 100, 0, '#000000')
    expect(rects).toEqual([])
  })
})
