import type { AttachableType, Scan } from '@dash4/shared'
import { api } from '@/services/api'

/** Fiche proposée pour classer un scan. */
export interface TargetOption {
  id: number
  label: string
  detail: string | null
}

type Rec = { id: number; name?: string | null; title?: string | null; number?: string | null; client?: { name: string } | null; project?: { name: string } | null }

/** Libellé d'une fiche dans la recherche : « D-0042 — Caméras hall », avec le client ou le projet en dessous. */
export function targetOption(record: Rec): TargetOption {
  const main = [record.number, record.title ?? record.name].filter((v) => v && String(v).trim()).join(' — ')
  const detail = [record.project?.name, record.client?.name].filter(Boolean).join(' · ')
  return { id: record.id, label: main || `#${record.id}`, detail: detail || null }
}

/** Recherche des fiches d'un type (10 premières). */
export async function searchTargets(type: AttachableType, search: string): Promise<TargetOption[]> {
  const filters = { search: search || undefined, per_page: 10 }
  const lists: Partial<Record<AttachableType, () => Promise<{ data: Rec[] }>>> = {
    projects: () => api.projects.list(filters),
    journals: () => api.journals.list(filters),
    quotes: () => api.quotes.list(filters),
    invoices: () => api.invoices.list(filters),
    purchases: () => api.purchases.list(filters),
    clients: () => api.clients.list(filters),
  }
  const list = lists[type]
  return list ? (await list()).data.map(targetOption) : []
}

/** Route de la fiche où le scan a été rattaché. */
export function attachedRoute(target: NonNullable<Scan['attached_to']>): { name: string; params: { id: number } } | null {
  const names: Partial<Record<AttachableType, string>> = {
    projects: 'project', journals: 'journal', quotes: 'quote', invoices: 'invoice', purchases: 'purchase', clients: 'client',
  }
  const name = names[target.type]
  return name ? { name, params: { id: target.id } } : null
}

export const fileSizeLabel = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1000))} Ko`)
