import { expect, test } from '@playwright/test'
import { mockApi, permissions } from './api'

test('une facture groupée se crée depuis plusieurs devis acceptés', async ({ page }) => {
  if (!permissions.includes('invoices.create')) permissions.push('invoices.create')
  const state = await mockApi(page)
  const quote = (id: number, tax: string, remaining: number) => ({
    id, number: `DEV-2026-000${id}`, title: `Lot ${id}`, issued_at: '2026-12-10', project: null, tax_mode: { value: tax, label: tax === 'vat' ? 'TVA' : 'Sans taxe' },
    vat_rate: 18, brs_rate: 5, net_amount: 40_000, invoiced_net: 40_000 - remaining, remaining_to_invoice: remaining, deposits_paid: id === 1 ? 10_000 : 0,
  })
  await page.route(/invoices\/groupable-quotes/, (r) =>
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data: [quote(1, 'vat', 40_000), quote(2, 'vat', 25_000), quote(3, 'none', 40_000)] }) }))
  await page.goto('/factures')
  await page.getByRole('button', { name: 'Facture groupée' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Client').fill('Client 00')
  await page.getByRole('option', { name: 'Client 002', exact: true }).click()
  const create = dialog.getByRole('button', { name: 'Créer le brouillon' })
  const check = (n: number) => dialog.getByRole('row').filter({ hasText: `DEV-2026-000${n}` }).getByRole('checkbox').click()

  await check(3)
  await check(2)
  await expect(dialog.getByText('même taxe')).toBeVisible()
  await expect(create).toBeDisabled()
  await check(3)
  await check(1)
  await expect(dialog.getByText('2 devis ·')).toBeVisible()
  await expect(dialog.getByText('Acomptes déjà payés : 10 000 F CFA')).toBeVisible()
  await create.click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes.find((w) => w.call === 'POST invoices')?.body).toMatchObject({ quote_ids: [1, 2], title: 'Facture groupée' })
})
