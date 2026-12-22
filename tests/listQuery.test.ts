import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { latest, parseValue, toQuery, useListQuery } from '../src/composables/useListQuery'
import { clearUnsaved, hasUnsaved, useUnsaved } from '../src/utils/unsaved'
import { canReload, isMissingChunk } from '../src/utils/newVersion'
import { askConfirm, askText, question, reply } from '../src/utils/ask'

describe('filtres des listes dans l’adresse', () => {
  it('n’écrit que ce qui diffère des valeurs par défaut', () => {
    const defaults = { scope: 'open', search: '', page: 1, per_page: 25, mine: false, is_active: true }
    expect(toQuery({ ...defaults }, defaults)).toEqual({})
    expect(toQuery({ scope: 'all', search: 'awa', page: 3, per_page: 50, mine: true, is_active: null }, defaults)).toEqual({ vue: 'all', q: 'awa', page: '3', par: '50', mine: 'oui', is_active: 'tous' })
  })

  it('relit une valeur avec son type et ignore une page absurde', () => {
    expect(parseValue('3', 1, false)).toBe(3)
    expect(parseValue('-2', 1, false)).toBe(1)
    expect(parseValue('non', true, false)).toBe(false)
    expect(parseValue('12', undefined, true)).toBe(12)
    expect(parseValue('2026', '', false)).toBe('2026')
  })

  it('suit les filtres, et recharge quand l’adresse change toute seule', async () => {
    const load = vi.fn()
    const filters = reactive({ scope: 'open', search: '', page: 1 })
    const View = { setup: () => (useListQuery(filters, load), () => null) }
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/devis', name: 'quotes', component: View }] })
    await router.push('/devis?q=awa&page=2&autre=1')
    mount({ template: '<RouterView />' }, { global: { plugins: [router] } })
    await nextTick()
    expect(filters).toMatchObject({ search: 'awa', page: 2 })
    filters.scope = 'all'
    await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({ q: 'awa', page: '2', autre: '1', vue: 'all' }))
    expect(load).not.toHaveBeenCalled()
    await router.push('/devis')
    await nextTick()
    expect(filters).toMatchObject({ scope: 'open', search: '', page: 1 })
    expect(load).toHaveBeenCalledOnce()
  })

  it('seule la dernière demande compte', () => {
    const last = latest()
    const first = last()
    const second = last()
    expect([first(), second()]).toEqual([false, true])
  })
})

describe('saisies non enregistrées, questions et nouvelle version', () => {
  beforeEach(clearUnsaved)

  it('suit une saisie tant que le composant existe', () => {
    const scope = effectScope()
    const dirty = ref(false)
    scope.run(() => useUnsaved(dirty))
    expect(hasUnsaved()).toBe(false)
    dirty.value = true
    expect(hasUnsaved()).toBe(true)
    scope.stop()
    expect(hasUnsaved()).toBe(false)
  })

  it('une question à la fois', async () => {
    const first = askConfirm({ title: 'A', message: 'a', acceptLabel: 'Oui' })
    const second = askText({ title: 'B', label: 'Nom' })
    expect(await first).toBe(false)
    expect(question.value?.title).toBe('B')
    reply('  Plan RDC ')
    expect(await second).toBe('Plan RDC')
    expect(question.value).toBeNull()
  })

  it('reconnaît un fichier disparu et ne recharge pas en boucle', () => {
    expect(isMissingChunk(new TypeError('Failed to fetch dynamically imported module: /assets/x.js'))).toBe(true)
    expect(isMissingChunk(new TypeError('Failed to fetch'))).toBe(false)
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    expect([canReload(100_000, storage), canReload(110_000, storage), canReload(200_000, storage)]).toEqual([true, false, true])
  })
})
