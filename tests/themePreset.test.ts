import { describe, expect, it } from 'vitest'
import { darkSurface, lightSurface, mineralSurface, tablerDarkSurface, tablerSurface, tytoGold, tytoGreen } from '../src/theme/preset'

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

describe('thème Paper', () => {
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
    expect(contrast('#ffffff', tytoGreen[700])).toBeGreaterThanOrEqual(4.5) // boutons : blanc sur vert TYTO 700
  })
})

describe('thème Mineral', () => {
  it('sépare les cartes du fond et garde un texte lisible', () => {
    expect(contrast(mineralSurface[0], mineralSurface[50])).toBeGreaterThan(1.05)
    expect(contrast(mineralSurface[700], mineralSurface[0])).toBeGreaterThanOrEqual(7)
    expect(contrast(mineralSurface[600], mineralSurface[50])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(mineralSurface[500], mineralSurface[0])).toBeGreaterThanOrEqual(4.5)
  })
})

describe('thème Tabler', () => {
  it('sépare les cartes du fond et garde un texte lisible', () => {
    expect(contrast(tablerSurface[0], tablerSurface[50])).toBeGreaterThan(1.05)
    expect(contrast(tablerSurface[700], tablerSurface[0])).toBeGreaterThanOrEqual(10)
    expect(contrast(tablerSurface[600], tablerSurface[50])).toBeGreaterThanOrEqual(7)
    expect(contrast(tablerSurface[500], tablerSurface[0])).toBeGreaterThanOrEqual(4.5)
  })

  it('garde un texte lisible en sombre', () => {
    expect(contrast(tablerDarkSurface[0], tablerDarkSurface[900])).toBeGreaterThanOrEqual(10)
    expect(contrast(tablerDarkSurface[400], tablerDarkSurface[900])).toBeGreaterThanOrEqual(4.5) // texte secondaire
    expect(contrast('#5aa9e8', tablerDarkSurface[900])).toBeGreaterThanOrEqual(4.5) // liens
    expect(contrast(tablerDarkSurface[950], '#5aa9e8')).toBeGreaterThanOrEqual(6) // boutons
  })

  it('garde lisibles les boutons bleus et le menu bleu nuit', () => {
    expect(contrast('#ffffff', '#0561b7')).toBeGreaterThanOrEqual(6) // boutons
    expect(contrast('#e6ebf1', '#182433')).toBeGreaterThanOrEqual(7) // texte du menu
    expect(contrast('#a5b1c0', '#182433')).toBeGreaterThanOrEqual(4.5) // titres des menus
    expect(contrast('#ffffff', '#066fd1')).toBeGreaterThanOrEqual(4.5) // entrée active
  })
})

describe('thème sombre et couleurs TYTO', () => {
  it('garde un texte lisible sur les cartes sombres', () => {
    expect(contrast(darkSurface[0], darkSurface[900])).toBeGreaterThanOrEqual(7)
    expect(contrast(tytoGreen[400], darkSurface[900])).toBeGreaterThanOrEqual(4.5) // liens et boutons
  })

  it("rend lisibles le bouton doré et le menu vert foncé", () => {
    expect(contrast('#1d1b18', tytoGold[500])).toBeGreaterThanOrEqual(4.5) // texte du bouton « Demande »
    expect(contrast('#e8f3ed', '#0d3f2a')).toBeGreaterThanOrEqual(7) // texte du menu (Mineral)
    expect(contrast('#a8c6b6', '#0d3f2a')).toBeGreaterThanOrEqual(4.5) // titres des menus
    expect(contrast('#ffffff', '#1a7c4a')).toBeGreaterThanOrEqual(4.5) // entrée active
    expect(contrast('#6a645b', '#ece6d9')).toBeGreaterThanOrEqual(4.5) // titres des menus (Paper)
    expect(contrast('#86641a', '#ffffff')).toBeGreaterThanOrEqual(4.5) // or lisible sur blanc
  })
})
