import type { RouteLocationRaw } from 'vue-router'
import type { MenuEntry } from '@/menu'
import { api } from '@/services/api'

/** Un résultat de la recherche globale (barre du haut). */
export interface SearchHit {
  key: string
  title: string
  subtitle?: string
  icon: string
  to: RouteLocationRaw | string
}

export interface SearchGroup {
  key: string
  label: string
  hits: SearchHit[]
}

/** Où chercher : une liste de l'API (avec son filtre `search`), les droits pour la voir, et la forme des résultats. */
interface Source {
  key: string
  label: string
  permissions: string[]
  run: (q: string) => Promise<SearchHit[]>
}

const PER = 5

export const SEARCH_SOURCES: Source[] = [
  {
    key: 'clients',
    label: 'Clients',
    permissions: ['clients.view', 'clients.view.own'],
    run: async (q) =>
      (await api.clients.list({ search: q, per_page: PER, page: 1 })).data.map((c) => ({
        key: `client-${c.id}`,
        title: c.name,
        subtitle: c.type?.label,
        icon: 'pi pi-building',
        to: { name: 'client', params: { id: c.id } },
      })),
  },
  {
    key: 'contacts',
    label: 'Contacts',
    permissions: ['clients.view', 'clients.view.own'],
    run: async (q) =>
      (await api.contacts.list({ search: q, per_page: PER, page: 1 })).data.map((c) => ({
        key: `contact-${c.id}`,
        title: c.full_name,
        subtitle: [c.job_title, c.client?.name].filter(Boolean).join(' · ') || undefined,
        icon: 'pi pi-user',
        to: c.client_id ? { name: 'client', params: { id: c.client_id }, query: { onglet: 'contacts' } } : { name: 'contacts' },
      })),
  },
  {
    key: 'projects',
    label: 'Projets',
    permissions: ['projects.view', 'projects.view.own'],
    run: async (q) =>
      (await api.projects.list({ search: q, per_page: PER, page: 1 })).data.map((p) => ({
        key: `project-${p.id}`,
        title: p.name,
        subtitle: p.client?.name,
        icon: 'pi pi-briefcase',
        to: { name: 'project', params: { id: p.id } },
      })),
  },
  {
    key: 'quotes',
    label: 'Devis',
    permissions: ['quotes.view', 'quotes.view.own'],
    run: async (q) =>
      (await api.quotes.list({ search: q, per_page: PER, page: 1 })).data.map((d) => ({
        key: `quote-${d.id}`,
        title: d.number,
        subtitle: [d.title, d.client?.name].filter(Boolean).join(' · ') || undefined,
        icon: 'pi pi-file-edit',
        to: { name: 'quote', params: { id: d.id } },
      })),
  },
  {
    key: 'invoices',
    label: 'Factures',
    permissions: ['invoices.view'],
    run: async (q) =>
      (await api.invoices.list({ search: q, per_page: PER, page: 1 })).data.map((f) => ({
        key: `invoice-${f.id}`,
        title: f.number ?? 'Brouillon de facture',
        subtitle: [f.title, f.client?.name].filter(Boolean).join(' · ') || undefined,
        icon: 'pi pi-receipt',
        to: { name: 'invoice', params: { id: f.id } },
      })),
  },
  {
    key: 'tasks',
    label: 'Tâches',
    permissions: ['tasks.view', 'tasks.view.own'],
    run: async (q) =>
      (await api.tasks.list({ search: q, per_page: PER, page: 1 })).data.map((t) => ({
        key: `task-${t.id}`,
        title: t.title,
        subtitle: [t.status.label, t.project?.name].filter(Boolean).join(' · '),
        icon: 'pi pi-check-square',
        to: { name: 'task', params: { id: t.id } },
      })),
  },
  {
    key: 'articles',
    label: 'Articles',
    permissions: ['stock.view'],
    run: async (q) =>
      (await api.articles.list({ search: q, per_page: PER, page: 1 })).data.map((a) => ({
        key: `article-${a.id}`,
        title: a.designation,
        subtitle: a.reference ?? undefined,
        icon: 'pi pi-box',
        to: { name: 'article', params: { id: a.id } },
      })),
  },
]

/** Pages du menu dont le nom contient la recherche (sans accents ni majuscules). */
export function searchMenu(q: string, entries: MenuEntry[], max = 5): SearchHit[] {
  const needle = normalize(q)
  if (!needle) return []
  return entries
    .filter((e) => normalize(e.label).includes(needle))
    .slice(0, max)
    .map((e) => ({ key: `page-${e.to}`, title: e.label, subtitle: 'Page', icon: e.icon, to: e.to }))
}

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Lance la recherche dans les pages du menu et dans chaque liste que le compte peut voir ;
 * une source en erreur est ignorée, les groupes vides sont retirés.
 */
export async function globalSearch(q: string, entries: MenuEntry[], canAny: (p: string[]) => boolean): Promise<SearchGroup[]> {
  const sources = SEARCH_SOURCES.filter((s) => canAny(s.permissions))
  const results = await Promise.allSettled(sources.map((s) => s.run(q)))
  const groups: SearchGroup[] = [{ key: 'pages', label: 'Pages', hits: searchMenu(q, entries) }]
  results.forEach((r, i) => groups.push({ key: sources[i]!.key, label: sources[i]!.label, hits: r.status === 'fulfilled' ? r.value : [] }))
  return groups.filter((g) => g.hits.length)
}
