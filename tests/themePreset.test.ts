import { describe, expect, it } from 'vitest'
import { lightSurface } from '../src/theme/preset'

/** Rapport de contraste WCAG entre deux couleurs #rrggbb. */
function contrast(a: string, b: string): number {
  const channel = (hex: string, i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const lum = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5)
  const la = lum(a)
  const lb = lum(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

describe('thème clair', () => {
  it("n'utilise plus de blanc pur pour les cartes ni le fond", () => {
    expect(lightSurface[0].toLowerCase()).not.toBe('#ffffff')
    expect(contrast('#ffffff', lightSurface[0])).toBeGreaterThan(1.03)
    expect(contrast(lightSurface[0], lightSurface[50])).toBeGreaterThan(1.05) // cartes distinctes du fond
  })

  it('garde un texte bien lisible en pleine lumière', () => {
    expect(contrast(lightSurface[700], lightSurface[0])).toBeGreaterThanOrEqual(7) // texte
    expect(contrast(lightSurface[700], lightSurface[50])).toBeGreaterThanOrEqual(7)
    expect(contrast(lightSurface[600], lightSurface[50])).toBeGreaterThanOrEqual(4.5) // texte secondaire
    expect(contrast(lightSurface[500], lightSurface[0])).toBeGreaterThanOrEqual(4.5) // indications des champs
    expect(contrast('#ffffff', '#047857')).toBeGreaterThanOrEqual(4.5) // boutons : blanc sur vert 700 (Aura)
  })
})
