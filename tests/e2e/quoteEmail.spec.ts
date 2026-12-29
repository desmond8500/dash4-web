import { expect, test } from '@playwright/test'
import { mockApi } from './api'

const now = '2026-12-20T09:00:00Z'
const L = (value: string, label: string) => ({ value, label })
const quote = {
  id: 1, client_uuid: null, number: 'DEV-2026-0001', title: 'Vidéosurveillance', status: L('draft', 'Brouillon'), kind: L('standard', 'Devis'), group_quote_id: null,
  client_id: 1, client: { id: 1, name: 'Client 001' }, client_name: null, project_id: null, project: null, issued_at: '2026-12-10', valid_until: null, tax_mode: L('none', 'Sans'),
  total: 1000, subtotal: 1000, net_amount: 1000, tax_amount: 0, discount_rate: 0, discount_amount: 0, sections: [], emails: [], delivery_notes: [], deposits: [], invoices: [], is_favorite: false,
  can: { update: true, export: true, delete: true, validate: true }, created_at: now, updated_at: now, deleted_at: null,
}
const draft = { suggestions: [{ email: 'client@example.test', name: 'Client 001', label: null }], subject: 'Devis', message: 'Bonjour', default_signature_id: null, signatures: [] }

for (const supported of [true, false]) {
  test(supported ? 'un devis part avec un document du devis et un fichier ajouté' : 'pièces jointes au choix cachées si l’API ne sait pas les joindre', async ({ page }) => {
    await mockApi(page)
    let sent = ''
    const json = (data: unknown) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data }) })
    await page.route(/\/v1\/quotes\/1$/, (r) => r.fulfill(json(quote)))
    await page.route(/\/v1\/quotes\/1\/email-draft/, (r) => r.fulfill(json(supported ? { ...draft, attachments_max_bytes: 18 * 1024 * 1024 } : draft)))
    await page.route(/\/v1\/quotes\/1\/documents$/, (r) => r.fulfill(json([{ id: 7, name: 'Fiche technique.pdf', mime_type: 'application/pdf', size: 250_000, download_path: 'documents/7/download', creator: null, created_at: now }])))
    await page.route(/\/v1\/quotes\/1\/send$/, async (r) => {
      if (r.request().method() === 'OPTIONS') return r.fallback()
      sent = r.request().postDataBuffer()?.toString('utf8') ?? ''
      return r.fulfill(json({ ...quote, status: L('sent', 'Envoyé') }))
    })
    await page.goto('/devis/1')
    await page.getByRole('button', { name: 'Envoyer', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Objet')).toHaveValue('Devis')
    if (!supported) {
      await expect(dialog.getByRole('button', { name: 'Joindre un fichier' })).toHaveCount(0)
      return
    }
    await dialog.getByText('Fiche technique.pdf').click()
    await dialog.locator('input[type=file]').setInputFiles({ name: 'plan.dwg', mimeType: 'application/octet-stream', buffer: Buffer.from('plan') })
    await expect(dialog.getByText('Garder aussi ces fichiers dans les documents du devis')).toBeVisible()
    await dialog.getByRole('button', { name: 'Joindre un fichier' }).scrollIntoViewIfNeeded()
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
    await dialog.getByRole('button', { name: 'Envoyer', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(sent).toMatch(/name="document_ids\[\]"\r\n\r\n7/)
    expect(sent).toMatch(/name="files\[\]"; filename="plan\.dwg"/)
    expect(sent).toMatch(/name="keep_files"\r\n\r\n1/)
  })
}
