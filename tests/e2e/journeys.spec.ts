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
