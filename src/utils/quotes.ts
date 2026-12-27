import { QUOTE_STATUS_LABELS, QUOTE_TRANSITIONS } from '@dash4/shared'
import type { Quote, QuoteLine, QuoteLineCategory, QuoteStatus } from '@dash4/shared'
import type { Severity } from './clientRequests'

/** Coefficient proposé pour un nouvel article ou une nouvelle ligne libre (prix = coût × coefficient). */
export const DEFAULT_COEFFICIENT = 1.2

export function quoteStatusSeverity(status: QuoteStatus): Severity {
  switch (status) {
    case 'draft':
      return 'secondary'
    case 'sent':
      return 'info'
    case 'accepted':
      return 'success'
    case 'refused':
      return 'danger'
    default:
      return 'contrast'
  }
}

/** Prix unitaire et montant d'une ligne pendant la saisie (même calcul que l'API). */
export function linePrice(unitCost: number, coefficient: number, quantity: number): { unitPrice: number; total: number } {
  const unitPrice = Math.round(unitCost * coefficient)
  return { unitPrice, total: Math.round(unitPrice * quantity) }
}

export interface StatusAction {
  status: QuoteStatus
  label: string
  icon: string
  severity?: 'success' | 'danger' | 'secondary' | 'warn'
}

const ACTIONS: Record<QuoteStatus, Omit<StatusAction, 'status'>> = {
  draft: { label: 'Repasser en brouillon', icon: 'pi pi-replay', severity: 'secondary' },
  sent: { label: 'Marquer envoyé', icon: 'pi pi-send' },
  accepted: { label: 'Accepté', icon: 'pi pi-check', severity: 'success' },
  refused: { label: 'Refusé', icon: 'pi pi-times', severity: 'danger' },
  cancelled: { label: 'Annuler le devis', icon: 'pi pi-ban', severity: 'secondary' },
}

/**
 * Boutons de statut proposés : transitions permises, et « accepté » / « refusé »
 * seulement avec le droit de valider (sortir d'un devis accepté aussi).
 */
export function statusActions(quote: Pick<Quote, 'status' | 'can'>): StatusAction[] {
  if (!quote.can.update) return []
  const from = quote.status.value
  return QUOTE_TRANSITIONS[from]
    .filter((to) => quote.can.validate || (to !== 'accepted' && to !== 'refused' && from !== 'accepted'))
    .map((to) => ({ status: to, ...ACTIONS[to] }))
}

export function statusLabel(status: QuoteStatus): string {
  return QUOTE_STATUS_LABELS[status]
}

/** Coefficient lisible : 1,5 → « × 1,5 ». */
export function coefficientLabel(coefficient: number): string {
  return `× ${coefficient.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}`
}

/** Ordre des catégories pour le tri d'une section (centrale, organes, câble, accessoires, main-d'œuvre, autre). */
export const CATEGORY_ORDER: QuoteLineCategory[] = ['central', 'device', 'cable', 'accessory', 'service', 'other']

/**
 * Nouvel ordre des lignes d'une section, triées par catégorie.
 * Tri stable : dans une même catégorie, les lignes gardent leur ordre actuel.
 */
export function sortedByCategory(lines: Array<Pick<QuoteLine, 'id' | 'category'>>): number[] {
  return lines
    .map((line, index) => ({ line, index }))
    .sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.line.category.value) - CATEGORY_ORDER.indexOf(b.line.category.value) ||
        a.index - b.index,
    )
    .map(({ line }) => line.id)
}

/** Le quantitatif laisse de côté les forfaits, la main-d'œuvre et les lignes retirées : en reste-t-il au moins une ? */
export function hasQuantities(lines: Array<Pick<QuoteLine, 'category'> & Partial<Pick<QuoteLine, 'show_in_quantities'>>>): boolean {
  return lines.some((line) => line.category.value !== 'service' && line.show_in_quantities !== false)
}

/** Sections et lignes proposées au choix du quantitatif : tout sauf les forfaits ; sections sans matériel écartées. */
export function quantitiesSections<S extends { lines: Array<Pick<QuoteLine, 'category'>> }>(sections: S[]): S[] {
  return sections
    .map((s) => ({ ...s, lines: s.lines.filter((l) => l.category.value !== 'service') }))
    .filter((s) => s.lines.length > 0)
}

/**
 * Nom de secours du quantitatif, comme celui que donne l'API :
 * « Quantitatif - Client - Objet - DEV-2026-0001 - Bâtiment A.csv ».
 */
export function quantitiesFilename(
  quote: { number: string; title: string; client?: { name: string } | null },
  extension: 'pdf' | 'csv',
  sectionTitle?: string,
): string {
  const parts = ['Quantitatif', quote.client?.name, quote.title, quote.number, sectionTitle]
    .map((p) => (p ?? '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  return `${parts.join(' - ')}.${extension}`
}

/** Adresses e-mail saisies (séparées par des virgules, points-virgules ou espaces). */
export function parseEmails(input: string): { valid: string[]; invalid: string[] } {
  const parts = input
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean)
  const ok = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
  return { valid: parts.filter(ok).map((e) => e.toLowerCase()), invalid: parts.filter((e) => !ok(e)) }
}

/** Adresse proposée à l'envoi d'un document, tirée des contacts. */
export interface ContactEmailOption {
  email: string
  name: string
  detail: string | null
}

/**
 * Adresses e-mail des contacts trouvés (adresse principale et adresses secondaires), sans doublon et sans
 * celles déjà choisies.
 */
export function contactEmailOptions(
  contacts: Array<{ full_name: string; email: string | null; emails?: Array<{ address: string; label: string | null }>; client?: { name: string } | null; company?: string | null }>,
  exclude: string[] = [],
): ContactEmailOption[] {
  const seen = new Set(exclude.map((e) => e.toLowerCase()))
  const out: ContactEmailOption[] = []
  for (const c of contacts) {
    const company = c.client?.name ?? c.company ?? null
    const addresses = [
      ...(c.email ? [{ address: c.email, label: null as string | null }] : []),
      ...(c.emails ?? []),
    ]
    for (const a of addresses) {
      const email = a.address.trim().toLowerCase()
      if (!email || seen.has(email)) continue
      seen.add(email)
      out.push({ email, name: c.full_name, detail: [company, a.label].filter(Boolean).join(' · ') || null })
    }
  }
  return out
}

/**
 * Résumé d'une section réduite : nombre de lignes et quantité totale par catégorie, dans l'ordre du tri
 * (centrale, organes, câble…). Le libellé vient de la ligne (« Organe », « Câble »…).
 */
export function sectionSummary(
  lines: Array<Pick<QuoteLine, 'category' | 'quantity' | 'unit'>>,
): Array<{ category: QuoteLineCategory; label: string; lines: number; quantity: number; unit: string | null }> {
  const groups = new Map<QuoteLineCategory, { category: QuoteLineCategory; label: string; lines: number; quantity: number; unit: string | null; units: Set<string> }>()
  for (const line of lines) {
    const key = line.category.value
    const g = groups.get(key) ?? { category: key, label: line.category.label, lines: 0, quantity: 0, unit: null, units: new Set<string>() }
    g.lines += 1
    g.quantity += Number(line.quantity) || 0
    g.units.add(line.unit ?? '')
    groups.set(key, g)
  }
  return [...groups.values()]
    .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category))
    // Une seule unité pour la catégorie (ex. « m » pour le câble) : elle accompagne la quantité
    .map(({ units, ...g }) => ({ ...g, unit: units.size === 1 ? [...units][0] || null : null }))
}

/** Sections réduites d'un devis, gardées dans le navigateur (clé par devis). */
const collapsedKey = (quoteId: number) => `dash4.quote.${quoteId}.collapsed`
export function loadCollapsedSections(quoteId: number, storage: Pick<Storage, 'getItem'> = localStorage): number[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(collapsedKey(quoteId)) ?? '[]')
    return Array.isArray(value) ? value.filter((v): v is number => Number.isInteger(v)) : []
  } catch {
    return []
  }
}
export function saveCollapsedSections(quoteId: number, ids: number[], storage: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): void {
  try {
    if (ids.length) storage.setItem(collapsedKey(quoteId), JSON.stringify([...new Set(ids)]))
    else storage.removeItem(collapsedKey(quoteId))
  } catch {
    // Stockage indisponible (navigation privée…) : l'état reste en mémoire pour la page
  }
}

/** Section qui a des articles à commander (tout sauf les forfaits, quantité positive). */
export const hasPurchasableLines = (section: { lines: Pick<QuoteLine, 'category' | 'quantity'>[] }): boolean =>
  section.lines.some((l) => l.category.value !== 'service' && l.quantity > 0)

/** Sections proposées à la commande : une seule (`sectionId`) ou toutes (0, null). */
export function purchaseSections<S extends { id: number }>(sections: S[] | undefined, sectionId: number | null | undefined): S[] {
  return (sections ?? []).filter((s) => !sectionId || s.id === sectionId)
}
