import type { Page, Route } from '@playwright/test'

/** API simulée : un compte administrateur, 289 projets, 60 devis, 60 clients. Données fictives. */
const now = '2026-12-20T09:00:00Z'
const base = { client_uuid: null, created_at: now, updated_at: now, deleted_at: null }
const L = (value: string, label: string) => ({ value, label })

export const permissions = [
  'dashboard.view', 'clients.view', 'clients.create', 'clients.update', 'client_requests.view', 'client_requests.create', 'projects.view', 'projects.create',
  'quotes.view', 'quotes.create', 'prices.view', 'costs.view', 'tasks.view', 'tasks.create', 'tasks.assign', 'stock.view', 'purchases.view', 'invoices.view', 'journals.view', 'sites.view',
]
const user = {
  ...base, id: 1, firstname: 'Awa', lastname: 'Test', full_name: 'Awa Test', email: 'awa@example.test', phone: null, job_title: 'Gérante', avatar_url: null, is_active: true,
  account_type: L('manager', 'Gestionnaire'), roles: [{ name: 'admin', label: 'Administrateur' }], permissions, preferences: { theme: 'light', notifications: {} },
}
const range = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i + 1))
const projects = range(289, (i) => ({
  ...base, id: i, name: `Chantier ${String(i).padStart(3, '0')}`, description: null, status: L('in_progress', 'En cours'), client_id: 1, client: { id: 1, name: 'Client 001' }, parent_id: null,
  client_branding: false, manager_id: null, manager: null, start_date: null, end_date: null, address: null, latitude: null, longitude: null, logo_url: null, photo_url: null, is_favorite: false, can_update: true,
}))
const quotes = range(60, (i) => ({
  ...base, id: i, number: `DEV-2026-${String(i).padStart(4, '0')}`, title: `Lot ${i}`, status: L('sent', 'Envoyé'), kind: L('standard', 'Devis'), group_quote_id: null, client_id: 1,
  client: { id: 1, name: 'Client 001' }, project_id: null, issued_at: '2026-12-10', valid_until: null, tax_mode: L('none', 'Sans'), total: 1000 * i, is_favorite: false,
}))
const clients = range(60, (i) => ({
  ...base, id: i, name: `Client ${String(i).padStart(3, '0')}`, type: L('company', 'Entreprise'), status: L('active', 'Actif'), description: null, address: 'Dakar', is_favorite: false, logo_url: null, contacts: [], phones: [], emails: [],
}))
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const tasks = range(20, (i) => ({
  ...base, id: i, title: `Poser les caméras ${i}`, description: null, status: [L('todo', 'À faire'), L('in_progress', 'En cours'), L('done', 'Terminée'), L('blocked', 'Bloquée')][i % 4]!,
  priority: i % 3 ? L('normal', 'Normale') : L('high', 'Haute'), project_id: 1, project: { id: 1, name: 'Chantier 001', client: { id: 1, name: 'Client 001' } }, client_id: 1, client: { id: 1, name: 'Client 001' },
  quote_id: null, location: null, starts_at: `${day(0)}T08:30:00`, ends_at: `${day(0)}T10:30:00`, due_date: day(1), is_overdue: i % 5 === 0, assignees: [{ id: 1, full_name: 'Awa Test' }], subtasks: [],
  subtasks_done: 0, subtasks_count: 0, completed_at: null, created_by: 1, can: { update: true, progress: true, assign: true, delete: true },
}))
const lists: Record<string, Array<{ id: number }>> = { projects, quotes, clients, tasks }

/** Chantier du projet 1 : trois niveaux, un système de vidéosurveillance. */
const equipment = (id: number, name: string, level_id: number | null, quantity: number) => ({
  ...base, id, installed_system_id: 1, parent_id: null, name, type: null, model: null, serial_number: null, quantity, status: L('planned', 'Prévu'), characteristics: [], description: null, position: id, article_id: null, article: null, level_id, room_id: null,
})
const site = {
  project: { id: 1, name: 'Chantier 001' },
  buildings: [{ id: 1, name: 'Bâtiment A', description: null, position: 0, levels: ['SS1', 'RDC', 'R+1'].map((name, i) => ({ id: i + 1, name, description: null, position: i, rooms: [] })) }],
  systems: [{ id: 1, project_id: 1, building_id: null, system_id: null, system: null, name: 'Vidéosurveillance', description: null, position: 0, progress: 0, progress_entries: [], updated_at: now, equipment: [
    equipment(1, 'NVR 16 voies', 2, 1), equipment(2, 'Switch PoE', 3, 1), equipment(3, 'Caméra dôme', 3, 3), equipment(4, 'Caméra tube', 1, 4), equipment(5, 'Caméra dôme', null, 2),
  ] }],
  racks: [], progress: 0, equipment_count: 11, reception_reports_count: 0, can: { manage: false, create: false, delete: false }, updated_at: now,
}

export interface MockApi {
  /** Panne simulée : toutes les réponses deviennent des coupures. */
  down: boolean
  /** Contenu des écritures reçues, par « MÉTHODE chemin ». */
  writes: Array<{ call: string; body: Record<string, unknown> }>
}

/** `manageSite` : le compte peut modifier le chantier (plans DashCAD enregistrables). */
export async function mockApi(page: Page, options: { manageSite?: boolean; theme?: 'light' | 'dark' } = {}): Promise<MockApi> {
  const state: MockApi = { down: false, writes: [] }
  await page.addInitScript(() => localStorage.setItem('dash4.token', 'jeton'))
  await page.route('**/api/v1/**', async (route: Route) => {
    if (state.down) return route.abort('connectionfailed')
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace(/.*\/v1\//, '')
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(body) })
    if (request.method() === 'OPTIONS') return json({})
    if (request.method() !== 'GET') {
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>
      state.writes.push({ call: `${request.method()} ${path}`, body })
      return json({ data: { ...base, id: 999, ...body } }, 201)
    }
    if (path === 'auth/me') return json({ data: { ...user, preferences: { ...user.preferences, theme: options.theme ?? 'light' } } })
    if (path === 'projects/1/site') return json({ data: options.manageSite ? { ...site, can: { manage: true, create: true, delete: true } } : site })
    if (path === 'conversations/unread') return json({ data: { count: 0 } })
    if (path === 'dashboard') return json({ data: { layout: { order: [], hidden: [] }, widgets: {} } })
    if (/(summary|options|settings|company)$/.test(path)) return json({ data: {} })
    const [name, id] = path.split('/')
    const all = lists[name!] ?? []
    if (id && /^\d+$/.test(id) && path.split('/').length === 2) return json({ data: all.find((x) => x.id === Number(id)) ?? {} })
    const search = url.searchParams.get('search')?.toLowerCase()
    const found = path === name && search ? all.filter((x) => JSON.stringify(x).toLowerCase().includes(search)) : path === name ? all : []
    const size = Math.min(Number(url.searchParams.get('per_page') ?? 25), 100)
    const current = Number(url.searchParams.get('page') ?? 1)
    return json({
      data: found.slice((current - 1) * size, current * size),
      meta: { current_page: current, last_page: Math.max(1, Math.ceil(found.length / size)), per_page: size, total: found.length, server_time: now, unread_total: 0, unread: 0 },
    })
  })
  return state
}
