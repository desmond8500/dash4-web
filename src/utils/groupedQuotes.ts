import { EDITABLE_QUOTE_STATUSES } from '@dash4/shared'
import type { GroupedQuoteSummary, Quote } from '@dash4/shared'

/** Devis groupé : regroupe de petits devis d'un client pour les facturer en une fois. */
export function isGroupedQuote(quote: Pick<Quote, 'kind'>): boolean {
  return quote.kind?.value === 'grouped'
}

/** On ajoute ou retire des devis tant que le devis groupé est modifiable (brouillon ou envoyé). */
export function canManageGroup(quote: Pick<Quote, 'kind' | 'status' | 'can'>): boolean {
  return isGroupedQuote(quote) && quote.can.update && EDITABLE_QUOTE_STATUSES.includes(quote.status.value)
}

/** Total net HT des devis regroupés (montants visibles avec `prices.view` seulement). */
export function groupedNetTotal(quotes: Pick<GroupedQuoteSummary, 'net_amount'>[]): number {
  return quotes.reduce((sum, q) => sum + (q.net_amount ?? 0), 0)
}

/** Devis proposés à l'ajout : pas déjà dans le devis groupé, filtrés par numéro, objet ou projet. */
export function groupCandidates<T extends Pick<Quote, 'id' | 'number' | 'title'> & { project?: { name: string } | null }>(
  candidates: T[],
  alreadyIn: number[],
  search = '',
): T[] {
  const term = search.trim().toLowerCase()
  return candidates
    .filter((q) => !alreadyIn.includes(q.id))
    .filter((q) => !term || [q.number, q.title, q.project?.name].some((v) => v?.toLowerCase().includes(term)))
}
