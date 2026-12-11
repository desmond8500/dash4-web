import { updateSurfacePalette } from '@primeuix/themes'
import { isDarkTheme, type Theme } from '@dash4/shared'
import { darkSurface, mineralSurface, paperSurface } from '@/theme/preset'

const KEY = 'dash4.theme'
const STYLE_KEY = 'dash4.lightStyle'

/** Style du thème clair : Mineral (cartes blanches, menu vert foncé) ou Paper (blancs cassés). */
export type LightStyle = 'mineral' | 'paper'

/** Choix proposé à l'utilisateur : les deux thèmes clairs, le sombre, ou comme l'appareil. */
export type ThemeChoice = LightStyle | 'dark' | 'system'

export const THEME_CHOICES: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: 'mineral', label: 'Mineral', icon: 'pi pi-sun' },
  { value: 'paper', label: 'Paper', icon: 'pi pi-file' },
  { value: 'dark', label: 'Sombre', icon: 'pi pi-moon' },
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
    return localStorage.getItem(STYLE_KEY) === 'paper' ? 'paper' : 'mineral'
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

/** Applique le style clair (gris de PrimeVue + classe `theme-paper` / `theme-mineral`) et le mémorise. */
export function applyLightStyle(style: LightStyle, persist = true): void {
  const root = document.documentElement
  root.classList.toggle('theme-paper', style === 'paper')
  root.classList.toggle('theme-mineral', style === 'mineral')
  try {
    // PrimeVue accepte { light, dark } (deux schémas) même si son type ne le déclare pas
    const palettes = { light: style === 'paper' ? paperSurface : mineralSurface, dark: darkSurface }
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
  if (theme === 'dark' || theme === 'system') return theme
  return style
}

/** Thème du compte et style clair correspondant à un choix. */
export function resolveChoice(choice: ThemeChoice, currentStyle: LightStyle): { theme: Theme; style: LightStyle } {
  if (choice === 'mineral' || choice === 'paper') return { theme: 'light', style: choice }
  return { theme: choice, style: currentStyle }
}

/** Thème opposé à celui affiché (raccourci clair / sombre). */
export function toggledTheme(current: Theme): Theme {
  return isDarkTheme(current, prefersDark()) ? 'light' : 'dark'
}
