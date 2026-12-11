import { describe, expect, it, vi } from 'vitest'

describe('thème', () => {
  it('bascule entre clair et sombre', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { toggledTheme } = await import('../src/utils/theme')
    expect(toggledTheme('dark')).toBe('light')
    expect(toggledTheme('light')).toBe('dark')
    // « Comme l'appareil » avec un appareil en sombre : on passe en clair
    expect(toggledTheme('system')).toBe('light')
    vi.unstubAllGlobals()
  })

  it('traduit les choix Mineral, Paper, Sombre et appareil', async () => {
    const { resolveChoice, themeChoice } = await import('../src/utils/theme')
    expect(resolveChoice('paper', 'mineral')).toEqual({ theme: 'light', style: 'paper' })
    expect(resolveChoice('mineral', 'paper')).toEqual({ theme: 'light', style: 'mineral' })
    // Sombre et appareil gardent le style clair choisi avant
    expect(resolveChoice('dark', 'paper')).toEqual({ theme: 'dark', style: 'paper' })
    expect(resolveChoice('system', 'paper')).toEqual({ theme: 'system', style: 'paper' })
    expect(themeChoice('light', 'paper')).toBe('paper')
    expect(themeChoice('light', 'mineral')).toBe('mineral')
    expect(themeChoice('dark', 'paper')).toBe('dark')
    expect(themeChoice('system', 'mineral')).toBe('system')
  })

  it('mémorise le style clair, Mineral par défaut', async () => {
    const { applyLightStyle, storedLightStyle } = await import('../src/utils/theme')
    localStorage.removeItem('dash4.lightStyle')
    expect(storedLightStyle()).toBe('mineral')
    applyLightStyle('paper')
    expect(storedLightStyle()).toBe('paper')
    expect(document.documentElement.classList.contains('theme-paper')).toBe(true)
    applyLightStyle('mineral')
    expect(document.documentElement.classList.contains('theme-paper')).toBe(false)
  })
})
