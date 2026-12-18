import { describe, expect, it } from 'vitest'
import { visibleMenu } from '../src/menu'
import { formatQty, isPayable, paymentStatusSeverity, purchaseStatusSeverity, receivedProgress, receptionDraft, receptionPayload, signedQty, stockState } from '../src/utils/stock'

describe('stock et achats', () => {
  it('affiche les quantités et les mouvements signés', () => {
    expect(formatQty(2.5)).toBe('2,5')
    expect(signedQty(5)).toBe('+5')
    expect(signedQty(-2)).toBe('−2')
  })

  it('distingue rupture, stock bas et en stock', () => {
    expect(stockState({ quantity: 0, min_quantity: 3, is_low: true }).label).toBe('Rupture')
    expect(stockState({ quantity: 2, min_quantity: 3, is_low: true }).severity).toBe('warn')
    expect(stockState({ quantity: 9, min_quantity: null, is_low: false }).label).toBe('En stock')
    expect(purchaseStatusSeverity('partially_received')).toBe('warn')
    expect(purchaseStatusSeverity('price_request')).toBe('info')
  })

  it('propose le reste à recevoir et n\'envoie que les quantités positives', () => {
    const lines = [
      { id: 1, remaining_quantity: 4 },
      { id: 2, remaining_quantity: 0 },
      { id: 3, remaining_quantity: 2.5 },
    ]
    expect(receptionDraft(lines)).toEqual({ 1: 4, 3: 2.5 })
    expect(receptionPayload({ 1: 4, 3: 0, 5: null })).toEqual([{ id: 1, quantity: 4 }])
    expect(receivedProgress({ lines: [{ received_quantity: 6, quantity: 10 }, { received_quantity: 1, quantity: 1 }] } as never)).toEqual({ received: 7, ordered: 11 })
  })

  it('montre les articles du stock au technicien et au magasinier, Achats seulement avec un droit d\'achat', () => {
    const labels = (permissions: string[]) => visibleMenu((p) => p.some((x) => permissions.includes(x))).map((e) => e.label)
    expect(labels(['stock.view'])).toContain('Articles')
    expect(labels(['stock.view'])).not.toContain('Achats')
    expect(labels(['purchases.view.own'])).toContain('Achats')
  })
})

describe('paiements fournisseurs', () => {
  it('colore le statut de paiement et ne compte qu\'un achat commandé', () => {
    expect(paymentStatusSeverity('unpaid')).toBe('danger')
    expect(paymentStatusSeverity('partial')).toBe('warn')
    expect(paymentStatusSeverity('paid')).toBe('success')
    expect(isPayable('draft')).toBe(false)
    expect(isPayable('price_request')).toBe(false)
    expect(isPayable('received')).toBe(true)
    expect(isPayable('cancelled')).toBe(false)
  })
})

describe('fusion des brouillons d\'achat', () => {
  const p = (id: number, providerId: number, name: string, status = 'draft', edit = true) =>
    ({ id, provider_id: providerId, provider: { id: providerId, name }, status: { value: status, label: status }, can: { edit } }) as never

  it('regroupe les brouillons modifiables d\'un même fournisseur, s\'il y en a plusieurs', async () => {
    const { mergeableDrafts } = await import('../src/utils/stock')
    const groups = mergeableDrafts([p(1, 9, 'Sonatel'), p(2, 4, 'Anixter'), p(3, 9, 'Sonatel'), p(4, 4, 'Anixter'), p(5, 4, 'Anixter', 'ordered'), p(6, 7, 'Seul'), p(7, 7, 'Seul', 'draft', false)])

    expect(groups.map((g) => [g.providerName, (g.purchases as Array<{ id: number }>).map((x) => x.id)])).toEqual([
      ['Anixter', [4, 2]],
      ['Sonatel', [3, 1]],
    ])
  })
})
