import { expect, test } from '@playwright/test'
import { mockApi, permissions } from './api'

const L = (value: string, label: string) => ({ value, label })
const invoice = (id: number, total: number, remaining: number) => ({
  id, number: `FAC-2026-010${id}`, title: `Travaux ${id}`, status: remaining < total ? L('partially_paid', 'Partiellement payée') : L('issued', 'Émise'), client_id: 2, client: { id: 2, name: 'Client 002' },
  project: null, issued_at: '2026-12-01', due_at: '2026-12-31', is_overdue: false, total, remaining_amount: remaining, paid_amount: total - remaining, can: {},
})
const invoices = [invoice(1, 100_000, 100_000), invoice(2, 50_000, 30_000)]
const statement = {
  id: 5, number: 'REL-2026-0001', title: 'Relevé de factures', notes: null, issued_at: '2026-12-29', client_id: 2, client: { id: 2, name: 'Client 002' }, invoices, invoices_count: 2,
  total: 150_000, paid_amount: 20_000, deposits_amount: 0, deductible_deposits: 40_000, credited_amount: 0, remaining_amount: 130_000, emails: [], can: { update: true, delete: true }, created_at: null,
}

const deducted = {
  ...statement, invoices: [{ ...invoice(1, 100_000, 60_000), deposits_amount: 40_000 }, { ...invoice(2, 50_000, 30_000), deposits_amount: 0 }],
  paid_amount: 60_000, deposits_amount: 40_000, deductible_deposits: 0, remaining_amount: 90_000,
}

test('des factures émises se groupent dans un relevé, réglé en une fois', async ({ page }) => {
  if (!permissions.includes('invoices.create')) permissions.push('invoices.create')
  await mockApi(page)
  const sent: Record<string, unknown> = {}
  const json = (body: unknown) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  await page.route(/\/v1\/invoices\?/, (r) => r.fulfill(json({ data: invoices, meta: { current_page: 1, last_page: 1, per_page: 100, total: 2 } })))
  await page.route(/\/v1\/invoice-statements(\/5(\/payments|\/deduct-deposits)?)?$/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback()
    if (r.request().url().endsWith('deduct-deposits')) {
      sent.deduct = true
      return r.fulfill(json({ data: deducted }))
    }
    if (r.request().method() === 'POST') sent[r.request().url().endsWith('payments') ? 'payment' : 'create'] = r.request().postDataJSON()
    return r.fulfill(json({ data: 'payment' in sent ? { ...statement, paid_amount: 150_000, remaining_amount: 0 } : statement }))
  })
  await page.goto('/factures')
  await page.getByRole('button', { name: 'Grouper des factures' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Client').fill('Client 00')
  await page.getByRole('option', { name: 'Client 002', exact: true }).click()
  for (const n of [1, 2]) await dialog.getByRole('row').filter({ hasText: `FAC-2026-010${n}` }).getByRole('checkbox').click()
  await expect(dialog.getByText('2 factures ·')).toBeVisible()
  await dialog.getByRole('button', { name: 'Créer le relevé' }).click()

  await expect(page).toHaveURL(/\/factures\/releves\/5/)
  await expect(page.getByRole('heading', { name: 'REL-2026-0001' })).toBeVisible()
  expect(sent.create).toMatchObject({ invoice_ids: [1, 2], title: 'Relevé de factures', deduct_deposits: true })
  await page.getByRole('button', { name: 'Déduire des factures' }).click()
  await expect(page.getByRole('columnheader', { name: 'Acompte déduit' })).toBeVisible()
  await expect(page.getByText('acomptes déduits 40 000 F CFA')).toBeVisible()
  expect(sent.deduct).toBe(true)
  await page.getByRole('button', { name: 'Enregistrer le règlement' }).click()
  await expect(page.getByText('Soldé')).toBeVisible()
  expect(sent.payment).toMatchObject({ amount: 90_000, method: 'bank_transfer' })
})

test('un relevé se modifie : date, texte, factures ajoutées et retirées', async ({ page }) => {
  await mockApi(page)
  let sent: Record<string, unknown> = {}
  const json = (body: unknown) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  const third = invoice(3, 70_000, 70_000)
  await page.route(/\/v1\/invoices\?/, (r) => r.fulfill(json({ data: [third, ...invoices], meta: { current_page: 1, last_page: 1, per_page: 100, total: 3 } })))
  await page.route(/\/v1\/invoice-statements\/5$/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback()
    if (r.request().method() !== 'PATCH') return r.fulfill(json({ data: statement }))
    sent = r.request().postDataJSON()
    return r.fulfill(json({ data: { ...statement, title: 'Relevé corrigé', notes: 'À régler en janvier', invoices: [invoices[0], third], total: 170_000, remaining_amount: 170_000 } }))
  })
  await page.goto('/factures/releves/5')
  await page.getByRole('button', { name: 'Modifier', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const box = (n: number) => dialog.getByRole('row').filter({ hasText: `FAC-2026-010${n}` }).getByRole('checkbox')
  await expect(dialog.getByRole('row').filter({ hasText: 'FAC-2026-010' })).toHaveCount(3)
  await expect(box(1)).toBeChecked()
  await expect(box(3)).not.toBeChecked()
  await box(2).click()
  await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  await box(3).click()
  await expect(dialog.getByText('1 ajoutée')).toBeVisible()
  await dialog.getByLabel('Titre du relevé').fill('Relevé corrigé')
  await dialog.getByLabel('Texte (imprimé sur le relevé)').fill('À régler en janvier')
  await dialog.getByRole('button', { name: 'Enregistrer' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByText('À régler en janvier')).toBeVisible()
  await expect(page.getByRole('link', { name: 'FAC-2026-0103' })).toBeVisible()
  expect(sent).toEqual({ title: 'Relevé corrigé', issued_at: '2026-12-29', notes: 'À régler en janvier', invoice_ids: [1, 3], deduct_deposits: true })
})

test('des factures s\'ajoutent au relevé et s\'ordonnent à la main', async ({ page }) => {
  await mockApi(page)
  const sent: Record<string, unknown>[] = []
  const json = (body: unknown) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  const all = [...invoices, invoice(3, 70_000, 70_000)]
  let state = { ...statement, manual_order: false }
  await page.route(/\/v1\/invoices\?/, (r) => r.fulfill(json({ data: all, meta: { current_page: 1, last_page: 1, per_page: 100, total: 3 } })))
  await page.route(/\/v1\/invoice-statements\/5$/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback()
    if (r.request().method() === 'PATCH') {
      const body = r.request().postDataJSON() as { invoice_ids: number[]; manual_order?: boolean }
      sent.push(body)
      const ids = body.manual_order === false ? [...body.invoice_ids].sort() : body.invoice_ids
      state = { ...state, invoices: ids.map((id) => all[id - 1]!), manual_order: body.manual_order ?? state.manual_order }
    }
    return r.fulfill(json({ data: state }))
  })
  await page.goto('/factures/releves/5')
  await page.getByRole('button', { name: 'Ajouter des factures' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('row').filter({ hasText: 'FAC-2026-010' })).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: 'Ajouter au relevé' })).toBeDisabled()
  await dialog.getByRole('row').filter({ hasText: 'FAC-2026-0103' }).getByRole('checkbox').click()
  await dialog.getByRole('button', { name: 'Ajouter au relevé' }).click()
  await expect(dialog).toBeHidden()
  const links = page.getByRole('link', { name: /^FAC-/ })
  await expect(links).toHaveText(['FAC-2026-0101', 'FAC-2026-0102', 'FAC-2026-0103'])

  await page.getByRole('button', { name: 'Monter FAC-2026-0103' }).click()
  await expect(links).toHaveText(['FAC-2026-0101', 'FAC-2026-0103', 'FAC-2026-0102'])
  await expect(page.getByRole('button', { name: "Remettre dans l'ordre des dates" })).toBeEnabled()
  const row = (n: number) => page.getByRole('row').filter({ hasText: `FAC-2026-010${n}` })
  const from = (await row(2).locator('[data-pc-section="reorderablerowhandle"]').boundingBox())!
  const to = (await row(1).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, to.y + to.height / 2, { steps: 8 })
  await page.mouse.move(from.x + 12, to.y + 4, { steps: 4 })
  await page.mouse.up()
  await expect(links).toHaveText(['FAC-2026-0102', 'FAC-2026-0101', 'FAC-2026-0103'])
  await page.getByRole('button', { name: "Remettre dans l'ordre des dates" }).click()
  await expect(links).toHaveText(['FAC-2026-0101', 'FAC-2026-0102', 'FAC-2026-0103'])
  expect(sent).toEqual([
    { invoice_ids: [1, 2, 3], deduct_deposits: true },
    { invoice_ids: [1, 3, 2], manual_order: true },
    { invoice_ids: [2, 1, 3], manual_order: true },
    { invoice_ids: [2, 1, 3], manual_order: false },
  ])
})
