import { describe, expect, it } from 'vitest'
import { columnLabels, isLongCell, labelTables } from '@/utils/responsiveTables'

function table(html: string): HTMLDivElement {
  const root = document.createElement('div')
  root.innerHTML = html
  document.body.appendChild(root)
  return root
}

describe('responsiveTables', () => {
  it('reads PrimeVue column titles and labels each body cell', () => {
    const root = table(`<div class="p-datatable"><table class="p-datatable-table">
      <thead><tr><th><span class="p-datatable-column-title">Nom</span></th><th><span class="p-datatable-column-title">Type</span></th><th></th></tr></thead>
      <tbody><tr><td>Acme</td><td>Client</td><td><button>x</button></td></tr></tbody></table></div>`)
    labelTables(root)
    const t = root.querySelector('table')!
    expect(columnLabels(t)).toEqual(['Nom', 'Type', ''])
    expect(t.classList.contains('stack-table')).toBe(true)
    const cells = t.querySelectorAll('td')
    expect(cells[0]!.dataset.label).toBe('Nom')
    expect(cells[1]!.dataset.label).toBe('Type')
    expect(cells[2]!.dataset.label).toBeUndefined()
  })

  it('handles hand-made lists, colspan cells and long values', () => {
    const root = table(`<table class="list"><thead><tr><th>Désignation</th><th colspan="2">Montants</th></tr></thead>
      <tbody><tr><td>Caméra IP dôme 4MP avec vision nocturne</td><td>1</td><td>2</td></tr><tr><td colspan="3">Aucun</td></tr></tbody></table>`)
    labelTables(root)
    const rows = root.querySelectorAll('tbody tr')
    const first = rows[0]!.querySelectorAll('td')
    expect(first[1]!.dataset.label).toBe('Montants')
    expect(first[2]!.dataset.label).toBe('Montants')
    expect(first[0]!.dataset.long).toBe('')
    expect(isLongCell(first[1]!)).toBe(false)
    expect((rows[1]!.querySelector('td') as HTMLElement).dataset.label).toBeUndefined()
  })

  it('leaves keep-table tables alone', () => {
    const root = table(`<div class="keep-table"><table class="list"><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></div>`)
    labelTables(root)
    expect(root.querySelector('table')!.classList.contains('stack-table')).toBe(false)
    expect(root.querySelector('td')!.dataset.label).toBeUndefined()
  })
})
