import { describe, expect, it } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import { loadDocs, markWords, parseDocPage, searchDocs, slugify } from '../src/utils/docs'
import { visibleMenu } from '../src/menu'
import { resolveNavigation } from '../src/router/guard'

const files = import.meta.glob('../src/docs/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const DOCS = loadDocs(files)

describe('lecture des pages', () => {
  it('découpe titre, introduction, sections et mots-clés', () => {
    const page = parseDocPage(
      './03-devis.md',
      '# Devis\n\nIntro.\n<!-- mots-clés : remise, acompte -->\n## Créer\nTexte **gras**.\n### Détail\nSuite\n## Créer\nAutre',
    )
    expect(page).toMatchObject({ slug: 'devis', order: 3, title: 'Devis', intro: 'Intro.', keywords: 'remise, acompte' })
    expect(page.sections.map((s) => s.id)).toEqual(['devis--creer', 'devis--creer-2'])
    expect(page.sections[0]!.body).toContain('### Détail')
  })

  it('slugify ignore accents et ponctuation', () => {
    expect(slugify('Échéancier & relances !')).toBe('echeancier-relances')
  })

  it('toutes les pages du guide ont un titre, sont dans l\'ordre et ont des ancres uniques', () => {
    expect(DOCS.length).toBeGreaterThan(10)
    for (const p of DOCS) {
      expect(p.title).not.toBe(p.slug)
      expect(p.order).toBeLessThan(999)
    }
    expect(DOCS.map((p) => p.order)).toEqual([...DOCS.map((p) => p.order)].sort((a, b) => a - b))
    const ids = DOCS.flatMap((p) => p.sections.map((s) => s.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('aucun tableau Markdown (non rendu par renderMarkdown)', () => {
    for (const [name, raw] of Object.entries(files)) expect(raw, name).not.toMatch(/^\|.*\|\s*$/m)
  })
})

describe('recherche', () => {
  it('trouve sans accents ni majuscules, titres en premier', () => {
    const hits = searchDocs(DOCS, 'ECHEANCIER')
    expect(hits[0]?.page.slug).toBe('factures')
  })

  it('exige tous les mots', () => {
    const hits = searchDocs(DOCS, 'facture avoir')
    expect(hits.length).toBeGreaterThan(0)
    expect(searchDocs(DOCS, 'facture zzzintrouvable')).toEqual([])
  })

  it('cherche dans les mots-clés', () => {
    expect(searchDocs(DOCS, 'backup').some((h) => h.page.slug === 'administration')).toBe(true)
  })

  it('requête vide : aucun résultat', () => {
    expect(searchDocs(DOCS, '   ')).toEqual([])
  })

  it('marque les mots trouvés', () => {
    expect(markWords('Créer un devis', ['creer'])).toEqual([
      { text: 'Créer', hit: true },
      { text: ' un devis', hit: false },
    ])
  })
})

describe('accès réservé aux administrateurs', () => {
  it('menu : Documentation seulement pour un administrateur', () => {
    expect(visibleMenu(() => true).map((e) => e.to)).not.toContain('/documentation')
    expect(visibleMenu(() => false, true).map((e) => e.to)).toContain('/documentation')
  })

  it('page : interdite sans le rôle administrateur', () => {
    const to = { name: 'documentation', meta: { adminOnly: true }, fullPath: '/documentation' } as unknown as RouteLocationNormalized
    const state = { isAuthenticated: true, isTechnician: false, canAny: () => true }
    expect(resolveNavigation(to, state)).toEqual({ name: 'forbidden' })
    expect(resolveNavigation(to, { ...state, isAdmin: true })).toBe(true)
  })
})
