import { updateSurfacePalette } from '@primeuix/themes'
import { isDarkTheme, type Theme } from '@dash4/shared'
import { darkSurface, mineralSurface, paperSurface, tablerDarkSurface, tablerSurface } from '@/theme/preset'

const KEY = 'dash4.theme'
const STYLE_KEY = 'dash4.lightStyle'

/** Style du thème clair : Mineral (cartes blanches, menu vert foncé), Paper (blancs cassés) ou Tabler (bleu, menu bleu nuit). */
export type LightStyle = 'mineral' | 'paper' | 'tabler'

const LIGHT_SURFACES: Record<LightStyle, typeof mineralSurface> = { mineral: mineralSurface, paper: paperSurface, tabler: tablerSurface }

const isLightStyle = (value: unknown): value is LightStyle => typeof value === 'string' && Object.hasOwn(LIGHT_SURFACES, value)

/**
 * Choix proposé à l'utilisateur : les thèmes clairs, Sombre (TYTO), Tabler sombre, ou comme l'appareil.
 * Tabler sombre = thème `dark` du compte avec le style `tabler`.
 */
export type ThemeChoice = LightStyle | 'dark' | 'tabler-dark' | 'system'

export const THEME_CHOICES: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: 'mineral', label: 'Mineral', icon: 'pi pi-sun' },
  { value: 'paper', label: 'Paper', icon: 'pi pi-file' },
  { value: 'tabler', label: 'Tabler', icon: 'pi pi-th-large' },
  { value: 'dark', label: 'Sombre', icon: 'pi pi-moon' },
  { value: 'tabler-dark', label: 'Tabler sombre', icon: 'pi pi-moon' },
  { value: 'system', label: "Comme l'appareil", icon: 'pi pi-desktop' },
]

/** Thème mémorisé sur ce navigateur (pour l'écran de connexion, avant de connaître le compte). */
export function storedTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY) ?? (localStorage.getItem('dash4.dark') === '1' ? 'dark' : null)
    return v === 'dark' || v === 'light' ? v : 'system'
  } catch {
    return 'system'
  }
}

/** Style clair mémorisé sur ce navigateur (Mineral par défaut). */
export function storedLightStyle(): LightStyle {
  try {
    const v = localStorage.getItem(STYLE_KEY)
    return isLightStyle(v) ? v : 'mineral'
  } catch {
    return 'mineral'
  }
}

const prefersDark = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches

/** Applique le thème (classe `app-dark` de PrimeVue) et le mémorise. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('app-dark', isDarkTheme(theme, prefersDark()))
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // stockage indisponible : le thème suivra le compte à la prochaine connexion
  }
}

/** Applique le style clair (gris de PrimeVue + classe `theme-mineral`, `theme-paper` ou `theme-tabler`) et le mémorise. */
export function applyLightStyle(style: LightStyle, persist = true): void {
  const root = document.documentElement
  for (const name of Object.keys(LIGHT_SURFACES)) root.classList.toggle(`theme-${name}`, name === style)
  try {
    // PrimeVue accepte { light, dark } (deux schémas) même si son type ne le déclare pas
    const palettes = { light: LIGHT_SURFACES[style], dark: style === 'tabler' ? tablerDarkSurface : darkSurface }
    updateSurfacePalette(palettes as unknown as Parameters<typeof updateSurfacePalette>[0])
  } catch {
    // thème PrimeVue pas encore installé (tests) : les classes suffisent
  }
  if (!persist) return
  try {
    localStorage.setItem(STYLE_KEY, style)
  } catch {
    // stockage indisponible : Mineral par défaut à la prochaine visite
  }
}

/** Choix affiché pour un thème de compte et un style clair. */
export function themeChoice(theme: Theme, style: LightStyle): ThemeChoice {
  if (theme === 'dark') return style === 'tabler' ? 'tabler-dark' : 'dark'
  if (theme === 'system') return theme
  return style
}

/** Thème du compte et style clair correspondant à un choix. */
export function resolveChoice(choice: ThemeChoice, currentStyle: LightStyle): { theme: Theme; style: LightStyle } {
  if (isLightStyle(choice)) return { theme: 'light', style: choice }
  if (choice === 'tabler-dark') return { theme: 'dark', style: 'tabler' }
  // « Sombre » est celui de TYTO : on quitte Tabler ; « Comme l'appareil » garde le style, clair et sombre
  if (choice === 'dark') return { theme: 'dark', style: currentStyle === 'tabler' ? 'mineral' : currentStyle }
  return { theme: choice, style: currentStyle }
}

/** Thème opposé à celui affiché (raccourci clair / sombre). */
export function toggledTheme(current: Theme): Theme {
  return isDarkTheme(current, prefersDark()) ? 'light' : 'dark'
}
