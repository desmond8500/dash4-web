import type { Article, Purchase, PurchaseLine, PurchasePaymentStatus, PurchaseStatus } from '@dash4/shared'
import type { Severity } from './clientRequests'

/** Quantité lisible : 2,5 · 10. */
export function formatQty(value: number | null | undefined): string {
  return (value ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 })
}

/** Mouvement signé : « +5 », « −2 ». */
export function signedQty(value: number): string {
  return value > 0 ? `+${formatQty(value)}` : value < 0 ? `−${formatQty(-value)}` : '0'
}

/** État du stock d'un article : rupture, bas, normal. */
export function stockState(article: Pick<Article, 'quantity' | 'min_quantity' | 'is_low'>): { label: string; severity: Severity } {
  if (article.quantity <= 0) return { label: 'Rupture', severity: 'danger' }
  if (article.is_low) return { label: 'Stock bas', severity: 'warn' }
  return { label: 'En stock', severity: 'success' }
}

export function purchaseStatusSeverity(status: PurchaseStatus): Severity {
  switch (status) {
    case 'price_request':
    case 'ordered':
      return 'info'
    case 'partially_received':
      return 'warn'
    case 'received':
      return 'success'
    case 'cancelled':
      return 'contrast'
    default:
      return 'secondary'
  }
}

/** Quantités proposées à la réception : le reste à recevoir de chaque ligne. */
export function receptionDraft(lines: Pick<PurchaseLine, 'id' | 'remaining_quantity'>[]): Record<number, number> {
  return Object.fromEntries(lines.filter((l) => l.remaining_quantity > 0).map((l) => [l.id, l.remaining_quantity]))
}

/** Lignes à envoyer à l'API : seulement les quantités positives. */
export function receptionPayload(draft: Record<number, number | null>): Array<{ id: number; quantity: number }> {
  return Object.entries(draft)
    .map(([id, quantity]) => ({ id: Number(id), quantity: quantity ?? 0 }))
    .filter((l) => l.quantity > 0)
}

/** Avancement de la réception : « 6 / 10 ». */
export function receivedProgress(purchase: Pick<Purchase, 'lines'>): { received: number; ordered: number } {
  const lines = purchase.lines ?? []
  return {
    received: lines.reduce((t, l) => t + l.received_quantity, 0),
    ordered: lines.reduce((t, l) => t + l.quantity, 0),
  }
}

/**
 * Brouillons d'achat à fusionner : plusieurs brouillons modifiables chez le même fournisseur
 * (groupes par ordre alphabétique du fournisseur, achats du plus récent au plus ancien).
 */
export function mergeableDrafts<P extends Pick<Purchase, 'id' | 'provider_id' | 'provider' | 'status' | 'can'>>(purchases: P[]): Array<{ providerId: number; providerName: string; purchases: P[] }> {
  const groups = new Map<number, P[]>()
  for (const p of purchases) {
    if (p.status.value !== 'draft' || !p.can.edit) continue
    groups.set(p.provider_id, [...(groups.get(p.provider_id) ?? []), p])
  }
  return [...groups.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([providerId, list]) => ({ providerId, providerName: list[0]!.provider?.name ?? 'Fournisseur', purchases: [...list].sort((a, b) => b.id - a.id) }))
    .sort((a, b) => a.providerName.localeCompare(b.providerName, 'fr'))
}

/**
 * Quantité proposée pour commander un article : de quoi revenir à deux fois son seuil quand il est sous
 * le seuil (comme le réassort « stock bas » de l'API), sinon 1.
 */
export function suggestedOrderQuantity(article: Pick<Article, 'quantity' | 'min_quantity'>): number {
  const min = article.min_quantity ?? 0
  if (min <= 0 || article.quantity > min) return 1
  return Math.max(1, Math.ceil(min * 2 - Math.max(0, article.quantity)))
}

/** Couleur du statut de paiement au fournisseur : non payé, payé en partie, payé. */
export function paymentStatusSeverity(status: PurchasePaymentStatus | undefined): Severity {
  if (status === 'paid') return 'success'
  if (status === 'partial') return 'warn'
  return 'danger'
}

/** Le paiement compte une fois l'achat commandé (pas en brouillon, demande de prix ni annulé). */
export function isPayable(status: PurchaseStatus): boolean {
  return status === 'ordered' || status === 'partially_received' || status === 'received'
}
