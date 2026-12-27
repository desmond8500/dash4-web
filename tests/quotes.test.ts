import { describe, expect, it } from 'vitest'
import type { Quote } from '@dash4/shared'
import { visibleMenu } from '../src/menu'
import { DEFAULT_COEFFICIENT, coefficientLabel, hasQuantities, linePrice, quantitiesSections, parseEmails, quantitiesFilename, quoteStatusSeverity, sortedByCategory, statusActions, sectionSummary, loadCollapsedSections, saveCollapsedSections, hasPurchasableLines, purchaseSections } from '../src/utils/quotes'

const quote = (status: Quote['status']['value'], can: Partial<Quote['can']> = {}) =>
  ({
    status: { value: status, label: status },
    can: { update: true, validate: false, delete: false, export: true, edit_prices: true, ...can },
  }) as Pick<Quote, 'status' | 'can'>

describe('devis', () => {
  it('calcule le prix pendant la saisie comme l\'API : coût × coefficient, arrondi au franc', () => {
    expect(linePrice(50000, 1.5, 4)).toEqual({ unitPrice: 75000, total: 300000 })
    expect(linePrice(333, 1.333, 3)).toEqual({ unitPrice: 444, total: 1332 })
    expect(linePrice(1000, 1, 0.5)).toEqual({ unitPrice: 1000, total: 500 })
  })

  it('propose « accepté » et « refusé » seulement avec le droit de valider', () => {
    expect(statusActions(quote('sent')).map((a) => a.status)).toEqual(['draft', 'cancelled'])
    expect(statusActions(quote('sent', { validate: true })).map((a) => a.status)).toEqual([
      'draft',
      'accepted',
      'refused',
      'cancelled',
    ])
    expect(statusActions(quote('accepted'))).toEqual([])
    expect(statusActions(quote('draft', { update: false }))).toEqual([])
  })

  it('colore les statuts et affiche le coefficient', () => {
    expect(quoteStatusSeverity('accepted')).toBe('success')
    expect(quoteStatusSeverity('refused')).toBe('danger')
    expect(coefficientLabel(1.5)).toBe('× 1,5')
  })

  it('montre le menu Devis avec quotes.view ou quotes.view.own', () => {
    const menuFor = (permissions: string[]) =>
      visibleMenu((wanted) => wanted.some((p) => permissions.includes(p))).map((e) => e.to)
    expect(menuFor(['quotes.view.own'])).toContain('/devis')
    expect(menuFor(['clients.view'])).not.toContain('/devis')
  })
})

describe('tri des lignes par catégorie', () => {
  const line = (id: number, category: string) => ({ id, category: { value: category, label: category } }) as never

  it('range centrale, organes, câble, accessoires, main-d\'œuvre puis autre', () => {
    expect(
      sortedByCategory([line(1, 'service'), line(2, 'cable'), line(3, 'central'), line(4, 'other'), line(5, 'device'), line(6, 'accessory')]),
    ).toEqual([3, 5, 2, 6, 1, 4])
  })

  it('garde l\'ordre actuel dans une même catégorie', () => {
    expect(sortedByCategory([line(7, 'device'), line(8, 'central'), line(9, 'device'), line(10, 'central')])).toEqual([8, 10, 7, 9])
  })
})

describe('destinataires de l\'envoi par e-mail', () => {
  it('sépare les adresses valides des autres, sans doublon de casse', () => {
    expect(parseEmails(' Client@Example.sn, direction@example.sn; pas-une-adresse ')).toEqual({
      valid: ['client@example.sn', 'direction@example.sn'],
      invalid: ['pas-une-adresse'],
    })
    expect(parseEmails('')).toEqual({ valid: [], invalid: [] })
  })
})

describe('quantitatif du devis', () => {
  it('ne compte pas les forfaits et la main-d\'œuvre', () => {
    const line = (value: string) => ({ category: { value, label: value } }) as never
    expect(hasQuantities([line('service'), line('device')])).toBe(true)
    expect(hasQuantities([line('service')])).toBe(false)
    expect(hasQuantities([])).toBe(false)
  })

  it('ne compte pas les lignes retirées du quantitatif', () => {
    expect(hasQuantities([{ category: { value: 'device', label: 'Organe' }, show_in_quantities: false }] as never)).toBe(false)
  })

  it('propose au choix les lignes de matériel, section par section', () => {
    const l = (id: number, value: string) => ({ id, category: { value, label: value } })
    const result = quantitiesSections([
      { id: 1, lines: [l(1, 'device'), l(2, 'service')] },
      { id: 2, lines: [l(3, 'service')] },
    ] as never[]) as Array<{ id: number; lines: Array<{ id: number }> }>
    expect(result.map((s) => [s.id, s.lines.map((x) => x.id)])).toEqual([[1, [1]]])
  })

  it('nomme le fichier comme l\'API, pour tout le devis ou une section', () => {
    const quote = { number: 'DEV-2026-0001', title: 'Alarme', client: { name: 'Hôtel Teranga' } }
    expect(quantitiesFilename(quote, 'csv')).toBe('Quantitatif - Hôtel Teranga - Alarme - DEV-2026-0001.csv')
    expect(quantitiesFilename(quote, 'pdf', 'Bâtiment A / RDC')).toBe('Quantitatif - Hôtel Teranga - Alarme - DEV-2026-0001 - Bâtiment A RDC.pdf')
  })
})

describe('section réduite', () => {
  it('résume les lignes par catégorie, dans l\'ordre du tri, avec l\'unité commune', () => {
    const l = (value: string, label: string, quantity: number, unit: string | null = null) => ({ category: { value, label }, quantity, unit }) as never
    expect(
      sectionSummary([l('device', 'Organe', 2), l('cable', 'Câble', 100, 'm'), l('central', 'Centrale', 1), l('device', 'Organe', 6), l('cable', 'Câble', 50, 'm'), l('other', 'Autre', 1, 'u'), l('other', 'Autre', 2, 'lot')]),
    ).toEqual([
      { category: 'central', label: 'Centrale', lines: 1, quantity: 1, unit: null },
      { category: 'device', label: 'Organe', lines: 2, quantity: 8, unit: null },
      { category: 'cable', label: 'Câble', lines: 2, quantity: 150, unit: 'm' },
      { category: 'other', label: 'Autre', lines: 2, quantity: 3, unit: null },
    ])
    expect(sectionSummary([])).toEqual([])
  })

  it('garde les sections réduites de chaque devis', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
    saveCollapsedSections(4, [12, 15, 12], storage)
    expect(loadCollapsedSections(4, storage)).toEqual([12, 15])
    expect(loadCollapsedSections(5, storage)).toEqual([])
    saveCollapsedSections(4, [], storage)
    expect(data.size).toBe(0)
    data.set('dash4.quote.6.collapsed', 'pas du json')
    expect(loadCollapsedSections(6, storage)).toEqual([])
  })

  it('commande une seule section ou tout le devis, sans les sections de forfaits', () => {
    const sections = [{ id: 1 }, { id: 2 }, { id: 3 }]
    expect(purchaseSections(sections, 2)).toEqual([{ id: 2 }])
    expect(purchaseSections(sections, 0)).toHaveLength(3)
    expect(purchaseSections(sections, null)).toHaveLength(3)
    expect(purchaseSections(undefined, 2)).toEqual([])
    const line = (value: string, quantity: number) => ({ category: { value, label: value }, quantity }) as Parameters<typeof hasPurchasableLines>[0]['lines'][number]
    expect(hasPurchasableLines({ lines: [line('service', 3)] })).toBe(false)
    expect(hasPurchasableLines({ lines: [line('service', 3), line('device', 0)] })).toBe(false)
    expect(hasPurchasableLines({ lines: [line('service', 3), line('device', 2)] })).toBe(true)
  })
})

describe('coefficient par défaut', () => {
  it('propose 1,2 : prix = coût × 1,2', () => {
    expect(DEFAULT_COEFFICIENT).toBe(1.2)
    expect(linePrice(10000, DEFAULT_COEFFICIENT, 2)).toEqual({ unitPrice: 12000, total: 24000 })
  })
})
