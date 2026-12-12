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

/** Dispositions du tableau de bord (choix gardé dans le navigateur, pas dans le compte). */
export type DashboardStyle = 'accueil' | 'cockpit' | 'compact'
export const DASHBOARD_STYLES: { value: DashboardStyle; label: string; icon: string }[] = [
  { value: 'accueil', label: 'Accueil', icon: 'pi pi-home' },
  { value: 'cockpit', label: 'Cockpit', icon: 'pi pi-chart-pie' },
  { value: 'compact', label: 'Compact', icon: 'pi pi-th-large' },
]
const STYLE_KEY = 'dash4.dashboard.style'

export function readDashboardStyle(storage: Pick<Storage, 'getItem'> | null = safeLocal()): DashboardStyle {
  try {
    const v = storage?.getItem(STYLE_KEY)
    return v === 'cockpit' || v === 'compact' ? v : 'accueil'
  } catch {
    return 'accueil'
  }
}

export function saveDashboardStyle(style: DashboardStyle): void {
  try {
    safeLocal()?.setItem(STYLE_KEY, style)
  } catch {
    // stockage indisponible : Accueil à la prochaine visite
  }
}

function safeLocal(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Chantiers par état d'avancement (anneau du Cockpit) et moyenne arrondie. */
export function siteBuckets(items: { progress: number }[]): { average: number; parts: { label: string; value: number; color: string }[] } {
  const done = items.filter((s) => s.progress >= 100).length
  const notStarted = items.filter((s) => s.progress <= 0).length
  const average = items.length ? Math.round(items.reduce((t, s) => t + s.progress, 0) / items.length) : 0
  return {
    average,
    parts: [
      { label: 'En cours', value: items.length - done - notStarted, color: '#1a7c4a' },
      { label: 'À démarrer', value: notStarted, color: '#c9a227' },
      { label: 'Terminés', value: done, color: '#0284c7' },
    ],
  }
}

/** Mes tâches : en retard, aujourd'hui, à venir (anneau du Cockpit). */
export function taskSplit(t: { open: number; overdue: number; today: number }): { label: string; value: number; color: string; to: object }[] {
  return [
    { label: 'En retard', value: t.overdue, color: '#dc2626', to: { name: 'tasks', query: { mine: '1' } } },
    { label: "Aujourd'hui", value: t.today, color: '#f59e0b', to: { name: 'tasks', query: { mine: '1' } } },
    { label: 'À venir', value: Math.max(t.open - t.overdue - t.today, 0), color: '#1a7c4a', to: { name: 'tasks', query: { mine: '1' } } },
  ]
}
