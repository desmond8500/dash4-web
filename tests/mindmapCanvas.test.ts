import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { SiteSurveyNode } from '@dash4/shared'
import MindmapCanvas from '@/components/surveys/MindmapCanvas.vue'

const branch = (id: string, parent: string | null = null): SiteSurveyNode =>
  ({ id, parent_id: parent, label: id, position: 0, article_id: null, article: null, quantity: null, unit: null, notes: null, color: null }) as unknown as SiteSurveyNode

/** Simule un clic dont le relâchement vise la surface (comme avec la capture du pointeur). */
async function tap(wrapper: ReturnType<typeof mount>, selector: string): Promise<void> {
  const svg = wrapper.get('svg.surface')
  await wrapper.get(selector).trigger('pointerdown', { pointerId: 1, clientX: 10, clientY: 10 })
  await svg.trigger('pointerup', { pointerId: 1, clientX: 10, clientY: 10 })
}

describe('MindmapCanvas', () => {
  const props = { title: 'Visite', nodes: [branch('a'), branch('b', 'a')], selected: null, collapsed: new Set<string>() }

  it('choisit le nœud touché à l’appui, même si le relâchement vise la surface', async () => {
    const wrapper = mount(MindmapCanvas, { props, attachTo: document.body })
    await tap(wrapper, '[data-node="b"] rect')
    expect(wrapper.emitted('select')?.at(-1)).toEqual(['b'])
    await tap(wrapper, '[data-node="root"] rect')
    expect(wrapper.emitted('select')?.at(-1)).toEqual(['root'])
  })

  it('replie une branche par sa pastille et désélectionne dans le vide', async () => {
    const wrapper = mount(MindmapCanvas, { props, attachTo: document.body })
    await tap(wrapper, '[data-toggle="a"] circle')
    expect(wrapper.emitted('toggle')?.at(-1)).toEqual(['a'])
    await tap(wrapper, 'svg.surface')
    expect(wrapper.emitted('select')?.at(-1)).toEqual([null])
  })
})
