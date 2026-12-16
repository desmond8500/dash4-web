import { describe, expect, it } from 'vitest'
import { suggestedOrderQuantity } from '../src/utils/stock'

describe('commander depuis la fiche article', () => {
  it('propose de revenir à deux fois le seuil quand l’article est sous son seuil', () => {
    expect(suggestedOrderQuantity({ quantity: 2, min_quantity: 5 })).toBe(8)
    expect(suggestedOrderQuantity({ quantity: 5, min_quantity: 5 })).toBe(5)
    expect(suggestedOrderQuantity({ quantity: -3, min_quantity: 4 })).toBe(8)
    expect(suggestedOrderQuantity({ quantity: 1.5, min_quantity: 2.5 })).toBe(4)
  })

  it('propose 1 sans seuil ou au-dessus du seuil', () => {
    expect(suggestedOrderQuantity({ quantity: 0, min_quantity: null })).toBe(1)
    expect(suggestedOrderQuantity({ quantity: 0, min_quantity: 0 })).toBe(1)
    expect(suggestedOrderQuantity({ quantity: 12, min_quantity: 5 })).toBe(1)
  })
})
