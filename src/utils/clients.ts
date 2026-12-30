import type { ClientStatus } from '@dash4/shared'

/** Couleur du badge de statut d'un client. */
export function statusSeverity(status: ClientStatus): 'success' | 'info' | 'secondary' {
  switch (status) {
    case 'active':
      return 'success'
    case 'prospect':
      return 'info'
    default:
      return 'secondary'
  }
}

/** Initiales affichées quand le client n'a pas de logo : « Société Générale » → « SG ». */
export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase()
  return (words[0]![0]! + words[1]![0]!).toUpperCase()
}

export const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const LOGO_MAX_BYTES = 2 * 1024 * 1024

/** Vérifie un logo avant l'envoi (l'API refait la même vérification). Renvoie le message d'erreur, ou null. */
export function logoError(file: { type: string; size: number }): string | null {
  if (!LOGO_TYPES.includes(file.type)) return 'Le logo doit être une image JPEG, PNG ou WebP.'
  if (file.size > LOGO_MAX_BYTES) return 'Le logo ne peut pas dépasser 2 Mo.'
  return null
}

// ---------------------------------------------------------------------------
// Fiche client : vue d'ensemble et filtres des onglets
// ---------------------------------------------------------------------------

/** Filtres par statut des listes de la fiche ; le premier de chaque liste est celui par défaut. */
export const CLIENT_TAB_FILTERS = {
  projects: [
    { value: 'open', label: 'En cours', statuses: ['planned', 'in_progress', 'on_hold'] },
    { value: 'all', label: 'Tous', statuses: null },
  ],
  quotes: [
    { value: 'all', label: 'Tous', statuses: null },
    { value: 'pending', label: 'En attente', statuses: ['draft', 'sent'] },
    { value: 'accepted', label: 'Acceptés', statuses: ['accepted'] },
  ],
  invoices: [
    { value: 'all', label: 'Toutes', statuses: null },
    { value: 'unpaid', label: 'À encaisser', statuses: ['issued', 'partially_paid'] },
  ],
  requests: [
    { value: 'open', label: 'Ouvertes', statuses: ['new', 'in_progress'] },
    { value: 'all', label: 'Toutes', statuses: null },
  ],
} as const

export type ClientTabWithFilter = keyof typeof CLIENT_TAB_FILTERS

/** Filtres d'un onglet, sous une forme commune. */
export function filtersOf(tab: ClientTabWithFilter): ReadonlyArray<{ value: string; label: string; statuses: readonly string[] | null }> {
  return CLIENT_TAB_FILTERS[tab]
}

/** Garde les éléments dont le statut correspond au filtre (filtre inconnu : tout). */
export function filterByStatus<T extends { status: { value: string } }>(items: T[], tab: ClientTabWithFilter, filter: string): T[] {
  const def = filtersOf(tab).find((f) => f.value === filter)
  if (!def?.statuses) return items
  return items.filter((item) => def.statuses!.includes(item.status.value))
}

/** Nombre d'éléments par filtre, pour les compteurs des boutons. */
export function countByFilter<T extends { status: { value: string } }>(items: T[], tab: ClientTabWithFilter): Record<string, number> {
  return Object.fromEntries(filtersOf(tab).map((f) => [f.value, filterByStatus(items, tab, f.value).length]))
}

export interface ClientOverview {
  activeProjects: number
  pendingQuotes: number
  acceptedQuotes: number
  /** Montant accepté (avec les prix). */
  acceptedAmount: number
  unpaidInvoices: number
  overdueInvoices: number
  /** Reste à encaisser. */
  toCollect: number
  openRequests: number
}

/** Chiffres clés de la fiche client, calculés sur les listes chargées. */
export function clientOverview(data: {
  projects: Array<{ status: { value: string } }>
  quotes: Array<{ status: { value: string }; total?: number }>
  invoices: Array<{ status: { value: string }; remaining_amount: number; is_overdue: boolean }>
  requests: Array<{ status: { value: string } }>
}): ClientOverview {
  const accepted = filterByStatus(data.quotes, 'quotes', 'accepted')
  const unpaid = filterByStatus(data.invoices, 'invoices', 'unpaid')
  return {
    activeProjects: filterByStatus(data.projects, 'projects', 'open').length,
    pendingQuotes: filterByStatus(data.quotes, 'quotes', 'pending').length,
    acceptedQuotes: accepted.length,
    acceptedAmount: accepted.reduce((sum, q) => sum + (q.total ?? 0), 0),
    unpaidInvoices: unpaid.length,
    overdueInvoices: unpaid.filter((i) => i.is_overdue).length,
    toCollect: unpaid.reduce((sum, i) => sum + (i.remaining_amount ?? 0), 0),
    openRequests: filterByStatus(data.requests, 'requests', 'open').length,
  }
}

/**
 * Onglets de la fiche et leur nom dans l'adresse (?onglet=…). « devis-groupes » (ancienne adresse)
 * ouvre l'onglet Devis sur les devis groupés.
 */
export const CLIENT_TAB_SLUGS = {
  projects: 'projets',
  quotes: 'devis',
  invoices: 'factures',
  requests: 'demandes',
  contacts: 'contacts',
  notes: 'notes',
  documents: 'documents',
  links: 'liens',
  comments: 'commentaires',
  portal: 'espace-client',
} as const

export type ClientTab = keyof typeof CLIENT_TAB_SLUGS

export function clientTabFromSlug(slug: unknown): { tab: ClientTab | null; grouped: boolean } {
  if (slug === 'devis-groupes') return { tab: 'quotes', grouped: true }
  const tab = (Object.keys(CLIENT_TAB_SLUGS) as ClientTab[]).find((t) => CLIENT_TAB_SLUGS[t] === slug) ?? null
  return { tab, grouped: false }
}
