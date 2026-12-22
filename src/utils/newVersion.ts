import { ref } from 'vue'
import type { Router } from 'vue-router'
import { hasUnsaved } from './unsaved'

/**
 * Après une mise en ligne, un onglet resté ouvert demande des fichiers qui n'existent plus. La page demandée est
 * alors rechargée avec la nouvelle version ; s'il y a une saisie en cours, un bandeau propose de recharger.
 */
export const newVersion = ref(false)

const KEY = 'dash4.reloaded'
/** Un seul rechargement automatique par minute : un fichier vraiment manquant ne fait pas tourner la page en boucle. */
const LOOP_MS = 60_000

export function isMissingChunk(error: unknown): boolean {
  return error instanceof Error && /dynamically imported module|importing a module script|module script failed|Unable to preload|MIME type/i.test(error.message)
}

export function canReload(now = Date.now(), storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage): boolean {
  if (now - Number(storage.getItem(KEY) ?? 0) < LOOP_MS) return false
  storage.setItem(KEY, String(now))
  return true
}

export function watchNewVersion(router: Router): void {
  // Morceau chargé hors navigation (éditeur, visionneuse…)
  window.addEventListener('vite:preloadError', () => (newVersion.value = true))
  router.onError((error, to) => {
    if (!isMissingChunk(error)) return
    newVersion.value = true
    if (navigator.onLine && !hasUnsaved() && canReload()) location.assign(to.fullPath)
  })
}
