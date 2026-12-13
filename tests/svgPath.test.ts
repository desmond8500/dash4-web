import { describe, expect, it } from 'vitest'
import { flattenPath } from '../src/utils/svgPath'
import { PLAN_SYMBOLS } from '@dash4/shared'

describe('aplatissement des tracés SVG', () => {
  it('lit un carré et ses commandes relatives', () => {
    expect(flattenPath('M3 3h18v18H3z')).toEqual([[[3, 3], [21, 3], [21, 21], [3, 21]]])
    expect(flattenPath('M1 1l2 0l0 2z')).toEqual([[[1, 1], [3, 1], [3, 3]]])
  })

  it('aplatit un cercle fait de deux arcs, sur son rayon', () => {
    const [ring] = flattenPath('M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', 16)
    expect(ring!.length).toBeGreaterThan(20)
    for (const [x, y] of ring!) expect(Math.hypot(x - 12, y - 12)).toBeCloseTo(10, 5)
  })

  it('donne des contours à tous les symboles intégrés, dans le carré de 24', () => {
    for (const s of PLAN_SYMBOLS) {
      const rings = flattenPath(s.path)
      expect(rings.length, s.key).toBeGreaterThan(0)
      for (const r of rings) for (const [x, y] of r) {
        expect(x, s.key).toBeGreaterThanOrEqual(-0.5)
        expect(x, s.key).toBeLessThanOrEqual(24.5)
        expect(y, s.key).toBeGreaterThanOrEqual(-0.5)
        expect(y, s.key).toBeLessThanOrEqual(24.5)
      }
    }
  })
})
