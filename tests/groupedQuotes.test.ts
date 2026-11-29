import { describe, expect, it } from 'vitest'
import { canManageGroup, groupCandidates, groupedNetTotal, isGroupedQuote } from '@/utils/groupedQuotes'

const quote = (kind: 'standard' | 'grouped', status: 'draft' | 'sent' | 'accepted', update = true) =>
  ({ kind: { value: kind, label: '' }, status: { value: status, label: '' }, can: { update } }) as never

describe('devis groupés', () => {
  it('reconnaît un devis groupé', () => {
    expect(isGroupedQuote(quote('grouped', 'draft'))).toBe(true)
    expect(isGroupedQuote(quote('standard', 'draft'))).toBe(false)
  })

  it('ajoute ou retire des devis seulement sur un devis groupé modifiable', () => {
    expect(canManageGroup(quote('grouped', 'draft'))).toBe(true)
    expect(canManageGroup(quote('grouped', 'sent'))).toBe(true)
    expect(canManageGroup(quote('grouped', 'accepted'))).toBe(false)
    expect(canManageGroup(quote('grouped', 'draft', false))).toBe(false)
    expect(canManageGroup(quote('standard', 'draft'))).toBe(false)
  })

  it('additionne le net HT des devis regroupés', () => {
    expect(groupedNetTotal([{ net_amount: 10000 }, { net_amount: 25000 }, {}])).toBe(35000)
  })

  it('propose les devis qui ne sont pas déjà regroupés, filtrés par la recherche', () => {
    const list = [
      { id: 1, number: 'CBA-001-26', title: 'Batterie', project: { name: 'ZI2' } },
      { id: 2, number: 'CBA-002-26', title: 'Moniteur', project: null },
      { id: 3, number: 'CBA-003-26', title: 'Caméra', project: { name: 'Siège' } },
    ]
    expect(groupCandidates(list, [2]).map((q) => q.id)).toEqual([1, 3])
    expect(groupCandidates(list, [], 'siège').map((q) => q.id)).toEqual([3])
    expect(groupCandidates(list, [], 'moniteur').map((q) => q.id)).toEqual([2])
  })
})
