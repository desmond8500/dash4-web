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

  it('propose Tabler clair et sombre, sans changer le Sombre de TYTO', async () => {
    const { applyLightStyle, resolveChoice, storedLightStyle, themeChoice, THEME_CHOICES } = await import('../src/utils/theme')
    expect(THEME_CHOICES.map((c) => c.value)).toContain('tabler')
    expect(resolveChoice('tabler', 'mineral')).toEqual({ theme: 'light', style: 'tabler' })
    expect(resolveChoice('tabler-dark', 'paper')).toEqual({ theme: 'dark', style: 'tabler' })
    expect(resolveChoice('dark', 'tabler')).toEqual({ theme: 'dark', style: 'mineral' })
    expect(resolveChoice('system', 'tabler')).toEqual({ theme: 'system', style: 'tabler' })
    expect(themeChoice('dark', 'tabler')).toBe('tabler-dark')
    expect(themeChoice('light', 'tabler')).toBe('tabler')
    applyLightStyle('paper')
    applyLightStyle('tabler')
    expect(storedLightStyle()).toBe('tabler')
    expect([...document.documentElement.classList].filter((c) => c.startsWith('theme-'))).toEqual(['theme-tabler'])
    localStorage.setItem('dash4.lightStyle', 'inconnu')
    expect(storedLightStyle()).toBe('mineral')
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
