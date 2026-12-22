import type { Site } from '@dash4/shared'

/** Emplacement d'un chantier : niveau (`l<id>`) ou pièce (`r<id>`), avec le chemin complet. */
export interface PlaceOption {
  key: string
  label: string
  level_id: number
  room_id: number | null
}

export function placeOptions(site: Pick<Site, 'buildings'>): PlaceOption[] {
  return site.buildings.flatMap((b) =>
    b.levels.flatMap((l) => [
      { key: `l${l.id}`, label: `${b.name} › ${l.name}`, level_id: l.id, room_id: null },
      ...l.rooms.map((r) => ({ key: `r${r.id}`, label: `${b.name} › ${l.name} › ${r.name}`, level_id: l.id, room_id: r.id })),
    ]),
  )
}

/** Clé de l'emplacement d'une ligne existante (pièce d'abord, sinon niveau). */
export function placeKeyOf(row: { level_id: number | null; room_id: number | null }): string | null {
  return row.room_id ? `r${row.room_id}` : row.level_id ? `l${row.level_id}` : null
}

/**
 * Lignes avec plusieurs emplacements cochés → une ligne par emplacement (même article, même
 * quantité). Sans emplacement : une seule ligne non placée. Les clés inconnues sont ignorées.
 */
export function expandPlaces<T extends { places: string[] }>(
  rows: T[],
  options: PlaceOption[],
): Array<Omit<T, 'places'> & { level_id: number | null; room_id: number | null }> {
  const byKey = new Map(options.map((o) => [o.key, o]))
  return rows.flatMap(({ places, ...row }) => {
    const targets = [...new Set(places)].map((k) => byKey.get(k)).filter((p): p is PlaceOption => !!p)
    return (targets.length ? targets : [null]).map((p) => ({ ...row, level_id: p?.level_id ?? null, room_id: p?.room_id ?? null }))
  })
}
