import type { DashboardLayout, DashboardWidgetKey, DashboardWidgets } from '@dash4/shared'

/** Monte ou descend un widget dans l'ordre du tableau de bord. */
export function moveWidget(order: DashboardWidgetKey[], key: DashboardWidgetKey, direction: -1 | 1): DashboardWidgetKey[] {
  const i = order.indexOf(key)
  const j = i + direction
  if (i < 0 || j < 0 || j >= order.length) return order
  const next = [...order]
  ;[next[i], next[j]] = [next[j]!, next[i]!]
  return next
}

export function toggleWidget(layout: DashboardLayout, key: DashboardWidgetKey): DashboardLayout {
  const hidden = layout.hidden.includes(key) ? layout.hidden.filter((k) => k !== key) : [...layout.hidden, key]
  return { order: layout.order, hidden }
}

/** Hauteur relative (0 à 1) des barres du graphique des encaissements. */
export function barHeights(values: number[]): number[] {
  const max = Math.max(...values, 0)
  return values.map((v) => (max > 0 ? v / max : 0))
}

/** « nov. » pour « 2026-11 ». */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, 1).toLocaleDateString('fr-FR', { month: 'short' })
}

/** Évolution en pourcentage d'un mois sur l'autre (null si le mois précédent est à zéro). */
export function trend(current: number, previous: number): number | null {
  if (!previous) return null
  return Math.round(((current - previous) / previous) * 100)
}

export type AlertTone = 'danger' | 'warn' | 'info'

export interface PriorityAlert {
  key: string
  count: number
  label: string
  tone: AlertTone
  /** Page à ouvrir (nom de route) et son filtre. */
  to: { name: string; query?: Record<string, string> }
}

/**
 * « Alertes et actions prioritaires » : ce qui demande une action, tiré des widgets déjà chargés
 * (rien de nouveau côté API). Les plus urgents d'abord, les compteurs à zéro sont omis.
 */
export function priorityAlerts(w: DashboardWidgets): PriorityAlert[] {
  const list: PriorityAlert[] = []
  const add = (key: string, count: number | undefined, label: string, tone: AlertTone, to: PriorityAlert['to']) => {
    if (count && count > 0) list.push({ key, count, label, tone, to })
  }
  add('my_tasks', w.my_tasks?.overdue, 'tâches en retard à traiter', 'danger', { name: 'tasks', query: { mine: '1' } })
  add('team_tasks', w.team_tasks?.overdue, "tâches de l'équipe en retard", 'danger', { name: 'tasks' })
  add('requests', w.client_requests?.late, 'demandes clients en retard', 'danger', { name: 'client-requests' })
  add('receivables', w.receivables?.overdue_count, 'factures impayées en retard', 'danger', { name: 'invoices' })
  add('contracts_ending', w.contracts?.ending, 'contrats à échéance proche', 'warn', { name: 'contracts' })
  add('contracts_due', w.contracts?.due, 'contrats à facturer', 'warn', { name: 'contracts', query: { filtre: 'due' } })
  add('stock', w.stock?.low, 'articles sous leur seuil', 'warn', { name: 'stock', query: { low: '1' } })
  add('unassigned', w.team_tasks?.unassigned, 'tâches sans personne', 'warn', { name: 'tasks' })
  add('blocked', w.team_tasks?.blocked, 'tâches bloquées', 'warn', { name: 'tasks' })
  add('expenses', w.expenses?.to_validate, 'dépenses à valider', 'info', { name: 'expenses' })
  add('tech', w.tech_space?.to_decide, "demandes d'accès à décider", 'info', { name: 'tech-space', query: { onglet: 'demandes' } })
  add('purchases', w.purchases?.awaiting, 'achats à réceptionner', 'info', { name: 'purchases' })
  return list
}
