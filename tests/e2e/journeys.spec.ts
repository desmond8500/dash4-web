import { expect, test, type Page } from '@playwright/test'
import { mockApi } from './api'

test('une tâche se rattache à un projet au-delà des 100 premiers', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/taches')
  await page.getByRole('button', { name: 'Nouvelle tâche' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Nouvelle tâche' })
  await dialog.getByRole('textbox', { name: 'Titre' }).fill('Poser les caméras')
  await dialog.getByRole('combobox', { name: 'Projet' }).pressSequentially('Chantier 257')
  await page.getByRole('option', { name: /Chantier 257/ }).click()
  await dialog.getByRole('button', { name: 'Créer la tâche' }).click()
  await expect.poll(() => api.writes.find((w) => w.call === 'POST tasks')?.body).toMatchObject({ title: 'Poser les caméras', project_id: 257 })
})

test('revenir d’une fiche retrouve la recherche et la page', async ({ page }) => {
  await mockApi(page)
  await page.goto('/devis')
  await page.getByRole('button', { name: 'Page 2' }).click()
  await expect(page).toHaveURL(/page=2/)
  await page.getByRole('link', { name: 'DEV-2026-0026' }).click()
  await expect(page).toHaveURL(/\/devis\/26/)
  await page.goBack()
  await expect(page.getByRole('link', { name: 'DEV-2026-0026' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
  // Le menu ramène à la liste sans filtre
  await page.getByRole('complementary').getByRole('link', { name: 'Devis', exact: true }).click()
  await expect(page.getByRole('link', { name: 'DEV-2026-0001' })).toBeVisible()
})

test('serveur injoignable au démarrage : la page demandée s’ouvre au retour, sans reconnexion', async ({ page }) => {
  const api = await mockApi(page)
  api.down = true
  await page.goto('/clients?q=Client+042')
  await expect(page.getByRole('heading', { name: 'Serveur injoignable' })).toBeVisible()
  await expect(page).toHaveURL(/\/clients\?q=/)
  api.down = false
  await page.getByRole('button', { name: 'Réessayer maintenant' }).click()
  await expect(page.getByRole('link', { name: 'Client 042' })).toBeVisible()
})

test('fermer une saisie en cours demande confirmation', async ({ page }) => {
  await mockApi(page)
  await page.goto('/clients')
  await page.getByRole('button', { name: 'Nouveau client' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nouveau client' })
  await dialog.getByRole('textbox').first().fill('ACME')
  await page.keyboard.press('Escape')
  const question = page.getByRole('dialog', { name: 'Saisie non enregistrée' })
  await question.getByRole('button', { name: 'Continuer la saisie' }).click()
  await expect(dialog.getByRole('textbox').first()).toHaveValue('ACME')
  await page.keyboard.press('Escape')
  await question.getByRole('button', { name: 'Quitter sans enregistrer' }).click()
  await expect(dialog).toBeHidden()
})

test('la fenêtre « Demande », chargée à la demande, s’ouvre vide et enregistre', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/clients')
  await expect(page.getByRole('link', { name: 'Client 001' })).toBeVisible()
  await page.keyboard.press('n')
  const dialog = page.getByRole('dialog', { name: 'Nouvelle demande' })
  await dialog.getByRole('textbox').first().fill('Rappeler le client')
  await dialog.getByRole('button', { name: /Noter|Enregistrer|Créer/ }).first().click()
  await expect.poll(() => api.writes.find((w) => w.call === 'POST client-requests')?.body).toMatchObject({ body: 'Rappeler le client' })
})

// `aria-allowed-attr` : défaut du champ mot de passe de PrimeVue (aria-expanded), sans correction de notre côté
async function violations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  return page.evaluate(async () => {
    const result = await (window as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> } }).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'], rules: { 'aria-allowed-attr': { enabled: false } } })
    return result.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
  })
}
for (const path of ['/', '/clients', '/projets', '/devis', '/taches', '/planning', '/stock', '/profil']) {
  test(`accessibilité WCAG AA : ${path}`, async ({ page }) => {
    await mockApi(page)
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(400)
    expect(await violations(page)).toEqual([])
  })
}

for (const [label, primary, dark] of [['Tabler', '#0561b7', false], ['Tabler sombre', '#5aa9e8', true]] as const) {
  test(`thème ${label} : choisi dans le profil, gardé après rechargement, accessible`, async ({ page }) => {
    test.setTimeout(60_000)
    await mockApi(page, { theme: dark ? 'dark' : 'light' })
    await page.goto('/profil')
    await page.locator('.pref-theme').getByRole('combobox').click()
    await page.getByRole('option', { name: label, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(/theme-tabler/)
    for (const path of ['/', '/clients', '/projets', '/devis', '/taches', '/planning', '/stock', '/profil']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(400)
      await expect(page.locator('html')).toHaveClass(/theme-tabler/)
      expect(await page.evaluate(() => document.documentElement.classList.contains('app-dark'))).toBe(dark)
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--p-primary-color').trim())).toBe(primary)
      expect(await violations(page), path).toEqual([])
    }
  })
}

test('le synoptique imagé se dessine depuis le chantier et garde ses réglages', async ({ page }) => {
  await mockApi(page)
  await page.goto('/projets/1?onglet=chantier')
  await page.getByRole('button', { name: 'Synoptique', exact: true }).or(page.getByRole('radio', { name: 'Synoptique', exact: true })).first().click()
  const drawing = page.getByRole('img', { name: /^Synoptique Vidéosurveillance, Bâtiment A/ })
  await expect(drawing).toBeVisible()
  await expect(drawing).toHaveAttribute('alt', /R\+1 : 1 Switch, 3 Dôme ; RDC : 1 NVR ; SS1 : 4 Caméra/)
  expect(await drawing.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(500)
  await expect(page.getByText('2 appareils sans niveau')).toBeVisible()
  expect(await violations(page)).toEqual([])
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Image' }).click()
  expect((await download).suggestedFilename()).toBe('Chantier 001 - Synoptique Vidéosurveillance - Bâtiment A.png')

  await page.getByRole('textbox', { name: 'Liaison entre étages' }).fill('Fibre OM3')
  await page.getByRole('textbox', { name: 'Indice' }).fill('B')
  await page.getByRole('textbox', { name: 'Indice' }).blur()
  await page.reload()
  await page.getByRole('button', { name: 'Synoptique', exact: true }).or(page.getByRole('radio', { name: 'Synoptique', exact: true })).first().click()
  await expect(page.getByRole('textbox', { name: 'Liaison entre étages' })).toHaveValue('Fibre OM3')
  await expect(page.getByRole('textbox', { name: 'Indice' })).toHaveValue('B')
  await page.screenshot({ path: 'test-results/synoptique.png', fullPage: true })
})

test('un plan s’ouvre dans DashCAD, un symbole se lie à un équipement et le plan s’enregistre', async ({ page }) => {
  const api = await mockApi(page, { manageSite: true })
  // DashCAD est servi par l'API : copie du paquet @dash4/shared
  const dist = new URL('../../node_modules/@dash4/shared/dist/dashcad/', import.meta.url)
  await page.route('**/dashcad/**', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!
    return route.fulfill({ status: 200, contentType: name.endsWith('.js') ? 'text/javascript' : 'text/html', path: decodeURIComponent(new URL(name, dist).pathname) })
  })
  const doc = JSON.stringify({ version: 2, data: [{ t: 5, p: [2, 2, 45, 75, 3], layer: 2 }], unitName: 'm' })
  const cadPlan = { ...{ client_uuid: null, created_at: null, deleted_at: null }, id: 7, project_id: 1, building_id: null, level_id: null, name: 'RDC DashCAD', kind: 'cad', revision: 3, mime: 'application/vnd.dashcad+json', size: doc.length, position: 0, download_path: 'plans/7/file', settings: {}, renders: [], markers: [], updated_at: null }
  await page.route('**/api/v1/plans/7/cad', async (route) => {
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(body) })
    if (route.request().method() === 'OPTIONS') return json({})
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as { markers: Array<{ equipment_id: number; label: string }> }
      api.writes.push({ call: 'PUT plans/7/cad', body })
      return json({ data: { ...cadPlan, revision: 4, markers: body.markers.map((m, i) => ({ id: i + 1, page: 1, ...m })) }, meta: { conflict: false, copied: false } })
    }
    return json({ data: { id: 7, name: 'RDC DashCAD', revision: 3, doc } })
  })
  await page.route('**/api/v1/projects/1/plans', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify({ data: [cadPlan] }) }))

  await page.goto('/projets/1/plans/7/dashcad')
  const cad = page.frameLocator('iframe[title="DashCAD"]')
  await expect(cad.locator('#docname')).toHaveText('RDC DashCAD')
  const frame = page.frames().find((f) => f.url().includes('/dashcad/'))!
  // Fiche de la caméra (variables de DashCAD, hors de window)
  await frame.evaluate('selected.clear(); selected.add(0); openCard()')
  await cad.getByRole('button', { name: 'Choisir…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Lier à un équipement du chantier' })
  await dialog.getByRole('textbox', { name: 'Chercher un équipement' }).fill('dome')
  await dialog.getByRole('button', { name: /Caméra dôme/ }).first().click()
  await expect(cad.locator('#dash4LinkName')).toHaveText('Caméra dôme')
  await frame.evaluate(() => (document.getElementById('card') as HTMLDialogElement).close())
  await expect(page.getByText('Non enregistré')).toBeVisible()

  await cad.getByRole('button', { name: 'Enregistrer dans Dash4' }).click()
  await expect.poll(() => api.writes.find((w) => w.call === 'PUT plans/7/cad')).toBeTruthy()
  const saved = api.writes.find((w) => w.call === 'PUT plans/7/cad')!.body as { base_revision: number; markers: Array<{ equipment_id: number }>; render: string; doc: string }
  expect(saved.base_revision).toBe(3)
  expect(saved.markers.map((m) => m.equipment_id)).toEqual([3])
  expect(saved.render).toMatch(/^data:image\/jpeg;base64,/)
  expect(JSON.parse(saved.doc).data[0].attrs.equipment).toBe('3')
  await expect(page.getByText('Non enregistré')).toBeHidden()
  await page.screenshot({ path: 'test-results/dashcad.png' })
})
