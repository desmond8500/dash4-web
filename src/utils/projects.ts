import type { ProjectChild, ProjectStatus } from '@dash4/shared'
import type { Severity } from './clientRequests'

export function projectStatusSeverity(status: ProjectStatus): Severity {
  switch (status) {
    case 'in_progress':
      return 'info'
    case 'planned':
      return 'secondary'
    case 'on_hold':
      return 'warn'
    case 'completed':
      return 'success'
    default:
      return 'danger'
  }
}

/** Date courte : « 01/12/2026 ». */
export function formatDate(iso: string | null): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return d && m && y ? `${d}/${m}/${y}` : ''
}

/** Période d'un projet : « du 01/12/2026 au 15/01/2027 », « à partir du … », « jusqu'au … ». */
export function periodLabel(start: string | null, end: string | null): string {
  if (start && end) return `du ${formatDate(start)} au ${formatDate(end)}`
  if (start) return `à partir du ${formatDate(start)}`
  if (end) return `jusqu'au ${formatDate(end)}`
  return ''
}

/** Date « AAAA-MM-JJ » pour l'API, à partir d'une date choisie dans le calendrier (heure locale). */
export function toApiDate(date: Date | null): string | null {
  if (!date) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function fromApiDate(iso: string | null): Date | null {
  if (!iso) return null
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : null
}

/** Lien vers la carte : coordonnées GPS en priorité, sinon l'adresse. */
export function mapsUrl(lat: number | null, lng: number | null, address: string | null): string | null {
  if (lat !== null && lng !== null) return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
  if (address) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
  return null
}

/** Taille lisible : « 850 o », « 12 Ko », « 3,4 Mo ». */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  return `${(bytes / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
}

export function fileIcon(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'pdf') return 'pi pi-file-pdf'
  if (['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext)) return 'pi pi-image'
  if (['xls', 'xlsx', 'ods', 'csv'].includes(ext)) return 'pi pi-file-excel'
  if (['doc', 'docx', 'odt', 'txt'].includes(ext)) return 'pi pi-file-word'
  return 'pi pi-file'
}

/** Mêmes règles que l'API, vérifiées avant l'envoi. */
export const DOCUMENT_EXTENSIONS = [
  'pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'csv', 'txt',
  'dwg', 'dxf', 'zip',
]
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024

export function documentError(file: { name: string; size: number }): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!DOCUMENT_EXTENSIONS.includes(ext)) return `Format non accepté (${ext || 'sans extension'}).`
  if (file.size > DOCUMENT_MAX_BYTES) return 'Le fichier dépasse 20 Mo.'
  return null
}

/** Pièces jointes d'un e-mail : mêmes limites que l'API (18 Mo au total, 10 fichiers ajoutés). */
export const EMAIL_MAX_BYTES = 18 * 1024 * 1024

export function emailFilesError(files: { name: string; size: number }[], totalBytes: number): string | null {
  for (const file of files) {
    const error = documentError(file)
    if (error) return `${file.name} : ${error}`
  }
  if (files.length > 10) return '10 fichiers ajoutés au plus.'
  return totalBytes > EMAIL_MAX_BYTES ? 'Les pièces jointes dépassent 18 Mo au total.' : null
}

/** Adresse web complète : ajoute https:// si l'utilisateur l'a oublié. */
export function normalizeUrl(url: string): string {
  const trimmed = url.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

/** Tâches ouvertes avec une échéance, de la plus proche (ou la plus en retard) à la plus lointaine. */
export function upcomingTasks<T extends { status: { value: string }; due_date: string | null; id: number }>(tasks: T[], max = 5): T[] {
  return tasks
    .filter((t) => t.due_date && !['done', 'cancelled'].includes(t.status.value))
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!) || a.id - b.id)
    .slice(0, max)
}

/** Échéance lisible : « En retard », « Aujourd'hui », « Demain » ou « 15 janv. », avec sa teinte. */
export function dueLabel(due: string, today = new Date()): { text: string; tone: 'late' | 'soon' | '' } {
  const pad = (n: number) => String(n).padStart(2, '0')
  const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const day = due.slice(0, 10)
  const t = iso(today)
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  if (day < t) return { text: 'En retard', tone: 'late' }
  if (day === t) return { text: "Aujourd'hui", tone: 'soon' }
  if (day === iso(tomorrow)) return { text: 'Demain', tone: 'soon' }
  const [y, m, d] = day.split('-').map(Number)
  return { text: new Date(y!, m! - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), tone: '' }
}

/**
 * Liste des projets : sans recherche ni filtre personnel, les sous-projets sont listés sous leur
 * parent (projets principaux seulement, avec leurs sous-projets) ; sinon liste à plat.
 */
export function nestedProjects(filters: { search: string; mine: boolean; favorite: boolean }): boolean {
  return !filters.search.trim() && !filters.mine && !filters.favorite
}

/** Sous-projets affichés sous leur parent : mêmes statuts que l'onglet choisi. */
export function childrenInScope(children: ProjectChild[] | undefined, scope: 'active' | 'completed' | 'all' | string): ProjectChild[] {
  const list = children ?? []
  if (scope === 'active') return list.filter((c) => ['planned', 'in_progress', 'on_hold'].includes(c.status.value))
  if (scope === 'completed') return list.filter((c) => ['completed', 'cancelled'].includes(c.status.value))
  return list
}
