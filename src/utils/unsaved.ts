import { onScopeDispose, watch, type Ref } from 'vue'
import { askConfirm } from './ask'

/**
 * Saisies pas encore enregistrées (fenêtres et éditeurs ouverts). Tant qu'il y en a une, quitter la page,
 * fermer l'onglet ou fermer la fenêtre demande une confirmation.
 */
const dirty = new Set<symbol>()

export const hasUnsaved = () => dirty.size > 0
export const clearUnsaved = () => dirty.clear()

/** Déclare une saisie en cours tant que `state` est vrai et que le composant est affiché. */
export function useUnsaved(state: Ref<boolean>): void {
  const key = Symbol('unsaved')
  watch(state, (value) => (value ? dirty.add(key) : dirty.delete(key)), { immediate: true, flush: 'sync' })
  onScopeDispose(() => dirty.delete(key))
}

export function confirmLeave(): Promise<boolean> {
  return askConfirm({
    title: 'Saisie non enregistrée',
    message: 'Ce que vous avez saisi sera perdu. Continuer quand même ?',
    acceptLabel: 'Quitter sans enregistrer',
    rejectLabel: 'Continuer la saisie',
    danger: true,
  })
}

/** Fermeture de l'onglet ou rechargement : le navigateur affiche son propre message. */
export function guardUnload(): void {
  window.addEventListener('beforeunload', (event) => {
    if (hasUnsaved()) event.preventDefault()
  })
}
