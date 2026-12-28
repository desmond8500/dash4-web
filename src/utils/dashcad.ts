import { API_URL } from '@/services/api'

/**
 * Adresse de DashCAD : servi par l'API (`/dashcad/index.html`), parce que la politique de sécurité du site web interdit
 * les scripts écrits dans la page, que DashCAD utilise. `VITE_DASHCAD_URL` pour une autre adresse (essai en local).
 */
export function dashcadUrl(apiUrl: string = API_URL, override: string | undefined = import.meta.env.VITE_DASHCAD_URL): string {
  if (override) return override
  const url = new URL(apiUrl)
  return `${url.origin}/dashcad/index.html`
}

/** Origine de DashCAD : seuls ses messages sont lus. */
export const dashcadOrigin = (src: string): string => new URL(src).origin
