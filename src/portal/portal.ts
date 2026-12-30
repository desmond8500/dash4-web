import type { InvoiceStatus, PortalFile, PortalQuoteRow, ProjectStatus, QuoteStatus } from '@dash4/shared'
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
