import type { InternStatus } from '@dash4/shared'

/** Couleur de l'état d'un stage. */
export function internSeverity(status: InternStatus): 'success' | 'info' | 'secondary' {
  return status === 'current' ? 'success' : status === 'upcoming' ? 'info' : 'secondary'
}

/** Avancement du stage en % (0 avant le début, 100 après la fin), d'après les dates AAAA-MM-JJ. */
export function internProgress(start: string, end: string, today: Date = new Date()): number {
  const t0 = Date.parse(`${start}T00:00:00`)
  const t1 = Date.parse(`${end}T23:59:59`)
  const now = today.getTime()
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) return 0
  return Math.round(Math.min(1, Math.max(0, (now - t0) / (t1 - t0))) * 100)
}
