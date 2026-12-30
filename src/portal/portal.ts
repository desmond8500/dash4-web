import type { InvoiceStatus, PortalEquipment, PortalFile, PortalQuoteRow, ProjectStatus, QuoteStatus } from '@dash4/shared'
import { formatDate } from '@/utils/projects'
import { openFile, saveFile } from '@/utils/files'
import { portalApi } from './session'

type Severity = 'secondary' | 'info' | 'success' | 'warn' | 'danger'

/** Statut d'un devis vu par le client : « Envoyé » se lit « À étudier » de son côté. */
export function quoteTag(status: { value: QuoteStatus; label: string }): { value: string; severity: Severity } {
  if (status.value === 'sent') return { value: 'À étudier', severity: 'info' }
  return { value: status.label, severity: status.value === 'accepted' ? 'success' : 'secondary' }
}

export function invoiceTag(status: { value: InvoiceStatus; label: string }): { value: string; severity: Severity } {
  if (status.value === 'paid') return { value: 'Réglée', severity: 'success' }
  return status.value === 'partially_paid' ? { value: 'Réglée en partie', severity: 'warn' } : { value: 'À régler', severity: 'info' }
}

export function projectTag(status: { value: ProjectStatus; label: string }): { value: string; severity: Severity } {
  return { value: status.label, severity: status.value === 'completed' ? 'success' : status.value === 'in_progress' ? 'info' : 'secondary' }
}

export interface QuoteGroup {
  project: PortalQuoteRow['project']
  quotes: PortalQuoteRow[]
}

/** Devis par projet : le projet du devis le plus récent d'abord, les devis sans projet à la fin. */
export function quotesByProject(quotes: PortalQuoteRow[]): QuoteGroup[] {
  const groups = new Map<number, QuoteGroup>()
  for (const q of quotes) {
    const key = q.project?.id ?? 0
    const group = groups.get(key) ?? { project: q.project, quotes: [] }
    group.quotes.push(q)
    groups.set(key, group)
  }
  const list = [...groups.values()]
  return [...list.filter((g) => g.project), ...list.filter((g) => !g.project)]
}

export interface EquipmentLevel {
  /** null : équipements sans niveau. */
  name: string | null
  rows: PortalEquipment[]
}

/** Équipements par niveau, dans l'ordre reçu ; un équipement secondaire reste sous son principal. `building` : bâtiment déjà affiché en titre. */
export function equipmentByLevel(rows: PortalEquipment[], building: string | null): EquipmentLevel[] {
  const groups = new Map<string, EquipmentLevel>()
  let current: EquipmentLevel | undefined
  for (const e of rows) {
    if (!e.secondary || !current) {
      const level = e.level === undefined ? e.location : e.level && [e.level.building === building ? null : e.level.building, e.level.name].filter(Boolean).join(' · ')
      current = groups.get(level ?? '') ?? { name: level ?? null, rows: [] }
      groups.set(level ?? '', current)
    }
    current.rows.push(e)
  }
  const list = [...groups.values()]
  return [...list.filter((g) => g.name), ...list.filter((g) => !g.name)]
}

export interface ArticleTotal {
  key: string
  name: string
  quantity: number
}

/** Quantité totale par article ; un équipement saisi sans article est compté par désignation et modèle. */
export function equipmentTotals(rows: PortalEquipment[]): ArticleTotal[] {
  const totals = new Map<string, ArticleTotal>()
  for (const e of rows) {
    const name = e.article?.name ?? [e.name, e.model].filter(Boolean).join(' · ')
    const key = e.article ? `a${e.article.id}` : name.toLowerCase()
    const total = totals.get(key) ?? { key, name, quantity: 0 }
    total.quantity += e.quantity
    totals.set(key, total)
  }
  return [...totals.values()]
}

/** « Le 12/01/2027 » ou « Du 12/01/2027 au 14/01/2027 ». */
export function daysLabel(from: string | null, to: string | null): string {
  if (!from) return ''
  return !to || to === from ? `Le ${formatDate(from)}` : `Du ${formatDate(from)} au ${formatDate(to)}`
}

/** PDF dans un nouvel onglet ; un document est enregistré. */
export async function openPortalFile(kind: PortalFile, id: number, name: string): Promise<void> {
  const blob = await portalApi.portal.file(kind, id)
  if (kind === 'documents') saveFile(blob, name)
  else openFile(blob, `${name}.pdf`)
}
