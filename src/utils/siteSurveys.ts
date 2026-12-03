import { ApiError, type SiteSurvey } from '@dash4/shared'

/**
 * Visites de chantier hors ligne sur le web : chaque carte modifiée est gardée dans le navigateur (`localStorage`)
 * jusqu'à ce que l'API l'ait reçue. `seq` distingue les versions : une réponse arrivée après une nouvelle
 * modification ne retire pas cette dernière.
 */
export interface PendingSurvey {
  survey: SiteSurvey
  seq: number
  /** Suppression à envoyer (la visite n'est plus affichée). */
  deleted?: boolean
  /** Refus de l'API (droits, validation) : à corriger, ne sera pas renvoyé tel quel. */
  error?: string
}

export type PendingMap = Record<string, PendingSurvey>

export const PENDING_KEY = 'dash4.siteSurveys.pending'

export interface KeyValue {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function readPending(storage: KeyValue | undefined): PendingMap {
  try {
    const raw = storage?.getItem(PENDING_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : null
    return parsed && typeof parsed === 'object' ? (parsed as PendingMap) : {}
  } catch {
    return {}
  }
}

export function writePending(storage: KeyValue | undefined, pending: PendingMap): void {
  try {
    storage?.setItem(PENDING_KEY, JSON.stringify(pending))
  } catch {
    // Stockage plein ou interdit : la carte reste en mémoire tant que la page est ouverte
  }
}

/** Erreur passagère (pas de réseau, session expirée, serveur indisponible) : on renverra plus tard. */
export function isRetryable(e: unknown): boolean {
  return !(e instanceof ApiError) || e.status === 0 || e.status === 401 || e.status === 408 || e.status === 429 || e.status >= 500
}

/** Liste affichée : versions du serveur, remplacées par celles pas encore envoyées, nouvelles en tête. */
export function mergeSurveys(server: SiteSurvey[], pending: PendingMap): SiteSurvey[] {
  const byUuid = new Map(server.map((s) => [s.uuid, s]))
  const fresh: SiteSurvey[] = []
  for (const [uuid, entry] of Object.entries(pending)) {
    if (entry.deleted) {
      byUuid.delete(uuid)
    } else if (byUuid.has(uuid)) {
      byUuid.set(uuid, entry.survey)
    } else {
      fresh.push(entry.survey)
    }
  }
  return [...fresh, ...byUuid.values()]
}

/** Client affiché : fiche client, sinon le prospect saisi sur place. */
export function surveyClientLabel(survey: SiteSurvey): string {
  return survey.client?.name ?? survey.prospect.name ?? survey.prospect.contact_name ?? '—'
}

export function without(pending: PendingMap, uuid: string): PendingMap {
  const copy = { ...pending }
  delete copy[uuid]
  return copy
}
