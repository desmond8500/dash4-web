import { expect, test } from '@playwright/test'
import { mockApi, permissions } from './api'

const L = (value: string, label: string) => ({ value, label })
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
const account = { name: 'Awa Ndiaye', email: 'awa@client.test', client: { name: 'Client 001' }, company: { name: 'TYTO Services', phone: '33 800 00 00', email: 'contact@tyto.test' }, currency: 'XOF' }
const quoteRow = { id: 4, number: 'DEV-2026-0004', title: 'Vidéosurveillance du siège', status: L('sent', 'Envoyé'), issued_at: '2026-12-10', valid_until: '2027-01-10', total: 3_540_000, project: { id: 2, name: 'Siège Plateau' }, unread: 1 }
const projectRow = { id: 2, name: 'Siège Plateau', status: L('in_progress', 'En cours'), start_date: '2026-12-01', end_date: '2027-02-28', progress: 45 }
const invoice = { id: 9, number: 'FAC-2026-0009', title: 'Acompte 40 %', status: L('partially_paid', 'Partiellement payée'), issued_at: '2026-12-15', due_at: '2027-01-15', total: 1_416_000, remaining_amount: 416_000 }
const project = {
  ...projectRow, address: 'Avenue Pompidou, Dakar', quotes: [quoteRow], invoices: [invoice], interventions: [{ from: '2027-01-12', to: '2027-01-14' }],
  systems: [{ id: 1, name: 'Vidéosurveillance', building: 'Bâtiment A', progress: 70, equipment: [
    { id: 1, name: 'Enregistreur 16 voies', model: 'DS-7616', location: 'RDC · Local technique', level: { name: 'RDC', building: 'Bâtiment A' }, room: 'Local technique', article: { id: 1, name: 'Enregistreur 16 voies' }, quantity: 1, status: L('commissioned', 'Mis en service'), secondary: false },
    { id: 2, name: 'Disque 4 To', model: null, location: null, level: null, room: null, article: null, quantity: 2, status: L('installed', 'Posé'), secondary: true },
    { id: 3, name: 'Caméra accueil', model: 'DS-2CD', location: 'RDC · Accueil', level: { name: 'RDC', building: 'Bâtiment A' }, room: 'Accueil', article: { id: 2, name: 'Caméra dôme 4 MP' }, quantity: 2, status: L('installed', 'Posé'), secondary: false },
    { id: 4, name: 'Caméra couloir', model: 'DS-2CD', location: 'R+1', level: { name: 'R+1', building: 'Bâtiment A' }, room: null, article: { id: 2, name: 'Caméra dôme 4 MP' }, quantity: 12, status: L('planned', 'Prévu'), secondary: false },
  ] }, { id: 2, name: "Contrôle d'accès", building: 'Bâtiment A', progress: 20, equipment: [] }],
  reports: [{ id: 3, title: 'Pose des caméras', type: 'Installation', date: '2026-12-18' }], reception_reports: [], documents: [{ id: 5, name: 'Plan RDC.pdf', size: 250_000, date: '2026-12-02' }],
}
const quote = {
  ...quoteRow, subtotal: 3_000_000, discount_amount: 0, tax: { label: 'TVA', amount: 540_000 },
  sections: [{ id: 1, title: 'Fournitures', lines: [{ id: 1, designation: 'Caméra dôme 4 MP', reference: 'DS-2CD', unit: 'u', quantity: 20, unit_price: 150_000, line_total: 3_000_000 }] }],
  grouped_quotes: [{ id: 41, number: 'DEV-2026-0002', title: 'Alarme intrusion', subtotal: 500_000, discount_amount: 50_000, sections: [{ id: 9, title: 'Détection', lines: [{ id: 90, designation: 'Détecteur de mouvement', reference: null, unit: 'u', quantity: 10, unit_price: 50_000, line_total: 500_000 }] }] }],
  messages: [{ id: 1, from_client: false, author: 'Modou Fall', body: 'Le délai est de deux semaines.', created_at: '2026-12-11T09:00:00Z' }],
}

test("un client se connecte, suit son projet et pose une question ; le jeton de l'ERP n'est jamais utilisé", async ({ page }) => {
  const calls: string[] = []
  let asked: unknown = null
  await page.addInitScript(() => localStorage.setItem('dash4.token', 'jeton-erp'))
  await page.route('**/api/v1/**', async (route) => {
    const r = route.request()
    const path = r.url().replace(/.*\/v1\//, '')
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
    if (r.method() === 'OPTIONS') return json({})
    calls.push(`${path} ${r.headers().authorization ?? '-'}`)
    if (path === 'portal/auth/login') return json({ token: 'jeton-client', account })
    if (path === 'portal/overview') return json({ data: { projects: [projectRow], quotes: [quoteRow, { ...quoteRow, id: 6, title: 'Alarme agence', project: { id: 3, name: 'Agence Thiès', visible: false }, unread: 0 }, { ...quoteRow, id: 7, title: 'Contrat annuel', project: null, unread: 0 }], invoices: [invoice] } })
    if (path === 'portal/projects/2') return json({ data: project })
    if (path === 'portal/quotes/4') return json({ data: quote })
    if (path === 'portal/quotes/4/messages') {
      asked = r.postDataJSON()
      return json({ data: [...quote.messages, { id: 2, from_client: true, author: 'Awa Ndiaye', body: 'Et la garantie ?', created_at: '2026-12-12T09:00:00Z' }] }, 201)
    }
    return json({ message: 'Inattendu' }, 500)
  })

  await page.goto('/client/projets/2')
  await expect(page).toHaveURL(/\/client\/connexion/)
  await page.getByLabel('Adresse e-mail').fill('awa@client.test')
  await page.locator('#p-password').fill('motdepasse2026')
  await page.getByRole('button', { name: 'Se connecter' }).click()

  // Retour à la page demandée
  await expect(page.getByRole('heading', { name: 'Siège Plateau' })).toBeVisible()
  await expect(page.getByText('Du 12/01/2027 au 14/01/2027')).toBeVisible()
  const equipment = page.getByRole('table', { name: 'Équipements : Vidéosurveillance' })
  const totals = page.getByRole('table', { name: 'Totaux par article : Vidéosurveillance' })
  await expect(totals.getByRole('row', { name: /Caméra dôme 4 MP/ })).toContainText('14')
  await expect(totals.getByRole('row')).toHaveCount(4)
  await expect(equipment).toBeHidden()
  await page.getByRole('button', { name: 'Par niveau' }).click()
  await expect(equipment.getByRole('row')).toHaveCount(7) // en-tête, 2 niveaux, 4 équipements
  await expect(equipment.getByRole('row', { name: /Enregistreur 16 voies/ })).toContainText('Local technique')
  await page.getByRole('tab', { name: /Rapports/ }).click()
  await expect(page.getByText('Pose des caméras')).toBeVisible()
  await expect(equipment).toBeHidden()
  await page.getByRole('tab', { name: /PV et documents/ }).click()
  await expect(page.getByText('Plan RDC.pdf')).toBeVisible()
  await page.getByRole('tab', { name: /Devis/ }).click()
  await expect(page).toHaveURL(/onglet=devis/)
  await page.getByRole('link', { name: 'Vidéosurveillance du siège' }).click()
  await expect(page.getByText('Caméra dôme 4 MP')).toBeVisible()
  await expect(page.getByText('Le délai est de deux semaines.')).toBeVisible()
  // Devis groupé : le contenu de chaque devis regroupé
  await expect(page.getByRole('heading', { name: 'Alarme intrusion' })).toBeVisible()
  await expect(page.getByText('Détecteur de mouvement')).toBeVisible()
  await page.getByPlaceholder('Votre question…').fill('Et la garantie ?')
  await page.getByRole('button', { name: 'Envoyer' }).click()
  await expect(page.locator('.message.mine')).toContainText('Et la garantie ?')
  expect(asked).toEqual({ body: 'Et la garantie ?' })
  await page.getByRole('link', { name: 'Accueil', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mes factures' })).toBeVisible()
  await expect(page.getByText('1 réponse')).toBeVisible()
  // Devis par projet ; pas de lien vers un projet qui n'est pas montré
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([/Siège Plateau/, /Agence Thiès/, /Autres devis/])
  await expect(page.getByRole('link', { name: 'Agence Thiès' })).toHaveCount(0)

  expect(calls.every((c) => c.startsWith('portal/'))).toBe(true)
  expect(calls.some((c) => c.includes('jeton-erp'))).toBe(false)
  expect(calls.filter((c) => !c.startsWith('portal/auth')).every((c) => c.endsWith('Bearer jeton-client'))).toBe(true)
})

test("l'équipe invite un client et choisit ce qu'il voit", async ({ page }) => {
  if (!permissions.includes('users.manage')) permissions.push('users.manage')
  const state = await mockApi(page)
  const json = (data: unknown, status = 200) => ({ status, contentType: 'application/json', headers: cors, body: JSON.stringify({ data }) })
  const invited = { id: 1, name: 'Awa Ndiaye', email: 'awa@client.test', contact_id: null, is_active: true, activated: false, invited_at: '2026-12-30T09:00:00Z', last_login_at: null }
  let accounts: unknown[] = []
  await page.route(/\/v1\/clients\/1\/portal$/, (r) => r.fulfill(json({ url: 'https://dash4.test/client', accounts, visible: { quotes: 3, projects: 0, invoices: 0 } })))
  await page.route(/\/v1\/clients\/1\/portal-accounts$/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback()
    accounts = [invited]
    return r.fulfill(json({ ...invited, invite_url: 'https://dash4.test/client/mot-de-passe?token=abc', email_sent: false }, 201))
  })
  await page.goto('/clients/1?onglet=espace-client')
  await page.getByLabel('Nom', { exact: true }).fill('Awa Ndiaye')
  await page.locator('#cp-email').fill('awa@client.test')
  await page.getByRole('button', { name: 'Inviter' }).click()
  await expect(page.getByText("n'est pas parti")).toBeVisible()
  await expect(page.getByText('mot-de-passe?token=abc')).toBeVisible()
  await expect(page.getByRole('button', { name: "Renvoyer l'invitation" })).toBeVisible()

  await page.route(/\/v1\/projects\/1$/, (r) => r.fulfill(json({
    id: 1, name: 'Chantier 001', description: null, status: L('in_progress', 'En cours'), client_id: 1, client: { id: 1, name: 'Client 001' }, client_visible: false, parent_id: null,
    client_branding: false, manager_id: null, manager: null, start_date: null, end_date: null, address: null, latitude: null, longitude: null, logo_url: null, photo_url: null, is_favorite: false, can_update: true,
  })))
  await page.route(/\/v1\/client-visibility\/projects\/1$/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback()
    state.writes.push({ call: 'PUT client-visibility', body: r.request().postDataJSON() })
    return r.fulfill(json({ client_visible: true }))
  })
  const journal = { id: 8, title: 'Pose des caméras', type: L('installation', 'Installation'), date: '2026-12-18', project_id: 1, project: null, client: null, participants: [], photos_count: 0, summary: null, client_visible: false, can: { update: true, delete: true } }
  await page.route(/\/v1\/journals\?.*project_id=1/, (r) => r.fulfill(json([journal])))
  await page.route(/\/v1\/client-visibility\/journals\/8$/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback()
    state.writes.push({ call: 'PUT visibilité rapport', body: r.request().postDataJSON() })
    return r.fulfill(json({ client_visible: true }))
  })
  await page.goto('/projets/1')
  await page.getByRole('button', { name: 'Caché du client : montrer' }).click()
  await expect(page.getByRole('button', { name: 'Visible par le client : cacher' })).toBeVisible()
  expect(state.writes.find((x) => x.call === 'PUT client-visibility')?.body).toEqual({ visible: true })

  // Un rapport se montre depuis la liste du projet, sans ouvrir sa fiche
  await page.getByRole('tab', { name: /Journaux/ }).click()
  await page.getByRole('row', { name: /Pose des caméras/ }).getByRole('button').click()
  await expect.poll(() => state.writes.find((x) => x.call === 'PUT visibilité rapport')?.body).toEqual({ visible: true })
  await expect(page).toHaveURL(/\/projets\/1/)
})
