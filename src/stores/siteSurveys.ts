import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { siteSurveyPayload, type SiteSurvey } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { isRetryable, readPending, without, writePending, type PendingMap } from '@/utils/siteSurveys'

const RETRY_MS = 30_000

/**
 * Visites de chantier : enregistrement local d'abord, envoi à l'API dès que possible (au retour du réseau et
 * toutes les 30 secondes). La carte reste modifiable sans connexion pendant toute la visite.
 */
export const useSiteSurveysStore = defineStore('siteSurveys', () => {
  const storage = typeof localStorage === 'undefined' ? undefined : localStorage
  const pending = ref<PendingMap>(readPending(storage))
  const online = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
  const sending = ref(new Set<string>())
  let seq = Math.max(0, ...Object.values(pending.value).map((p) => p.seq))
  const savedListeners = new Set<(survey: SiteSurvey) => void>()

  const pendingCount = computed(() => Object.values(pending.value).filter((p) => !p.error).length)
  const persist = () => writePending(storage, pending.value)

  function isPending(uuid: string): boolean {
    return !!pending.value[uuid]
  }
  function errorOf(uuid: string): string | undefined {
    return pending.value[uuid]?.error
  }
  function local(uuid: string): SiteSurvey | undefined {
    const p = pending.value[uuid]
    return p && !p.deleted ? p.survey : undefined
  }
  /** Prévenu quand l'API a reçu une carte (pour reprendre son numéro, son client, son devis). */
  function onSaved(listener: (survey: SiteSurvey) => void): () => void {
    savedListeners.add(listener)
    return () => savedListeners.delete(listener)
  }

  /** Garde la carte dans le navigateur et l'envoie. */
  function save(survey: SiteSurvey): Promise<void> {
    pending.value = { ...pending.value, [survey.uuid]: { survey: JSON.parse(JSON.stringify(survey)) as SiteSurvey, seq: ++seq } }
    persist()
    return send(survey.uuid)
  }

  function remove(survey: SiteSurvey): Promise<void> {
    pending.value = { ...pending.value, [survey.uuid]: { survey: JSON.parse(JSON.stringify(survey)) as SiteSurvey, seq: ++seq, deleted: true } }
    persist()
    return send(survey.uuid)
  }

  async function send(uuid: string): Promise<void> {
    const entry = pending.value[uuid]
    if (!entry || entry.error || sending.value.has(uuid)) return
    sending.value.add(uuid)
    try {
      let saved: SiteSurvey | null = null
      if (entry.deleted) {
        await api.siteSurveys.remove(uuid)
      } else {
        saved = await api.siteSurveys.save(uuid, siteSurveyPayload(entry.survey))
      }
      online.value = true
      if (pending.value[uuid]?.seq === entry.seq) {
        pending.value = without(pending.value, uuid)
        persist()
      }
      if (saved) savedListeners.forEach((l) => l(saved!))
    } catch (e) {
      if (isRetryable(e)) {
        online.value = false
      } else if (pending.value[uuid]?.seq === entry.seq) {
        pending.value = { ...pending.value, [uuid]: { ...entry, error: apiErrorMessage(e) } }
        persist()
      }
    } finally {
      sending.value.delete(uuid)
      // Modifiée pendant l'envoi : on envoie la nouvelle version
      const next = pending.value[uuid]
      if (next && next.seq !== entry.seq && !next.error && online.value) void send(uuid)
    }
  }

  async function flush(): Promise<void> {
    for (const uuid of Object.keys(pending.value)) await send(uuid)
  }

  /** Abandonne la version locale (refusée par l'API) : la carte reprend celle du serveur. */
  function discard(uuid: string): void {
    pending.value = without(pending.value, uuid)
    persist()
  }

  /** Après une correction, renvoie une version refusée. */
  function retry(uuid: string): Promise<void> {
    const entry = pending.value[uuid]
    if (!entry) return Promise.resolve()
    pending.value = { ...pending.value, [uuid]: { survey: entry.survey, seq: entry.seq, deleted: entry.deleted } }
    persist()
    return send(uuid)
  }

  let started = false
  function start(): void {
    if (started || typeof window === 'undefined') return
    started = true
    window.addEventListener('online', () => {
      online.value = true
      void flush()
    })
    window.addEventListener('offline', () => {
      online.value = false
    })
    setInterval(() => void flush(), RETRY_MS)
    void flush()
  }

  return { pending, online, pendingCount, isPending, errorOf, local, onSaved, save, remove, flush, discard, retry, start }
})
