/**
 * Tableaux (DataTable PrimeVue et listes `table.list`) lisibles sur téléphone : chaque cellule reçoit
 * l'intitulé de sa colonne dans `data-label`. Sous 640 px, `style.css` affiche
 * alors chaque ligne des tableaux marqués `stack-table` comme une carte (« Intitulé … valeur ») au lieu de colonnes
 * écrasées. Un tableau qui doit rester un tableau porte la classe `keep-table`.
 */

/** Intitulés des colonnes d'un tableau, dans l'ordre (chaîne vide pour une colonne sans titre). */
export function columnLabels(table: HTMLTableElement): string[] {
  const row = table.tHead?.rows[table.tHead.rows.length - 1]
  if (!row) return []
  const labels: string[] = []
  for (const th of Array.from(row.cells)) {
    const title = th.querySelector('.p-datatable-column-title')?.textContent ?? th.textContent ?? ''
    const label = title.replace(/\s+/g, ' ').trim()
    for (let i = 0; i < Math.max(th.colSpan, 1); i++) labels.push(label)
  }
  return labels
}

/** Au-delà de cette longueur, une valeur passe sous son intitulé. */
export const LONG_CELL_CHARS = 28

export function isLongCell(cell: HTMLElement): boolean {
  return (cell.textContent ?? '').replace(/\s+/g, ' ').trim().length > LONG_CELL_CHARS
}

/** Pose `data-label` sur les cellules du corps ; une cellule qui couvre plusieurs colonnes n'en reçoit pas. */
export function labelTable(table: HTMLTableElement): void {
  const labels = columnLabels(table)
  if (!labels.length) return
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      let col = 0
      for (const cell of Array.from(row.cells)) {
        const label = cell.colSpan > 1 ? '' : (labels[col] ?? '')
        if (label) {
          if (cell.dataset.label !== label) cell.dataset.label = label
        } else if (cell.dataset.label !== undefined) {
          delete cell.dataset.label
        }
        // Valeur longue : intitulé au-dessus, texte aligné à gauche
        const long = isLongCell(cell)
        if (long && cell.dataset.long === undefined) cell.dataset.long = ''
        else if (!long && cell.dataset.long !== undefined) delete cell.dataset.long
        col += Math.max(cell.colSpan, 1)
      }
    }
  }
}

/** Tableaux concernés : ceux de PrimeVue (DataTable), les listes faites main (`table.list`) et ceux marqués `stack-mobile`. */
export const STACK_SELECTOR = '.p-datatable table.p-datatable-table, table.list, table.stack-mobile'

/** Vrai si le tableau doit garder ses colonnes (classe `keep-table` sur lui ou un parent). */
export function keepsColumns(table: HTMLTableElement): boolean {
  return !!table.closest('.keep-table')
}

export function labelTables(root: ParentNode = document): void {
  root.querySelectorAll<HTMLTableElement>(STACK_SELECTOR).forEach((table) => {
    const stack = !keepsColumns(table)
    if (stack !== table.classList.contains('stack-table')) table.classList.toggle('stack-table', stack)
    if (stack) labelTable(table)
  })
}

/** Surveille la page et étiquette les tableaux à chaque changement (une fois par image). */
export function watchResponsiveTables(root: HTMLElement = document.body): () => void {
  if (typeof MutationObserver === 'undefined') return () => {}
  let frame = 0
  const run = () => {
    frame = 0
    labelTables(root)
  }
  const observer = new MutationObserver((records) => {
    // Nos propres changements d'attribut ne relancent rien (seuls les ajouts / retraits de nœuds comptent)
    if (frame || !records.some((r) => r.type === 'childList' || r.type === 'characterData')) return
    frame = requestAnimationFrame(run)
  })
  observer.observe(root, { childList: true, subtree: true, characterData: true })
  run()
  return () => {
    observer.disconnect()
    if (frame) cancelAnimationFrame(frame)
  }
}
