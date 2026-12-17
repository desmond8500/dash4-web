import { describe, expect, it } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import PrimeVue from 'primevue/config'
import DocumentationView from '../src/views/DocumentationView.vue'

describe('page Documentation', () => {
  it('affiche la première page puis les résultats de recherche', async () => {
    window.scrollTo = () => {}
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/documentation', component: DocumentationView }] })
    await router.push('/documentation?page=devis')
    const w = mount(DocumentationView, { global: { plugins: [router, PrimeVue] } })
    await flushPromises()
    expect(w.find('.doc-page h1').text()).toBe('Devis')
    expect(w.findAll('.doc-section').length).toBeGreaterThan(3)
    await w.find('input[type=search]').setValue('acompte')
    expect(w.findAll('.hit').length).toBeGreaterThan(0)
    expect(w.find('.hit mark').exists()).toBe(true)
  })
})
