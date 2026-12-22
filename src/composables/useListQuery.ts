import { onScopeDispose, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'

type Value = string | number | boolean | null | undefined

/** Noms courts dans l'adresse. */
const NAMES: Record<string, string> = { search: 'q', per_page: 'par', scope: 'vue', tab: 'vue' }
const nameOf = (key: string) => NAMES[key] ?? key

/** Valeur lue dans l'adresse, du même type que la valeur par défaut (`numbers` : nombres sans valeur par défaut). */
export function parseValue(raw: string, initial: Value, number: boolean): Value {
  if (typeof initial === 'boolean' || raw === 'oui' || raw === 'non') return raw === 'oui'
  if (typeof initial === 'number' || number) {
    const n = Number(raw)
    return Number.isInteger(n) && n > 0 ? n : initial
  }
  return raw
}

/** Filtres différents de leur valeur par défaut, prêts pour l'adresse. */
export function toQuery(filters: Record<string, unknown>, defaults: Record<string, Value>): Record<string, string> {
  const query: Record<string, string> = {}
  for (const key of Object.keys(defaults)) {
    const value = filters[key] as Value
    if (value === defaults[key] || value === undefined || value === null || value === '') {
      // « Tous » choisi alors que la valeur par défaut est autre chose
      if (value === null && defaults[key] !== null && defaults[key] !== undefined) query[nameOf(key)] = 'tous'
      continue
    }
    query[nameOf(key)] = typeof value === 'boolean' ? (value ? 'oui' : 'non') : String(value)
  }
  return query
}

/**
 * Garde les filtres d'une liste dans l'adresse : revenir d'une fiche, recharger ou partager le lien retrouve
 * la même recherche et la même page. À appeler juste après `reactive({ … })`, avant les `watch` de la page.
 *
 * `load` est rappelé quand l'adresse change sans changer de page (menu, bouton Précédent).
 */
export function useListQuery<F extends object>(filters: F, load: () => unknown, options: { defaults?: Partial<F>; numbers?: string[]; only?: string[] } = {}): void {
  const route = useRoute()
  const router = useRouter()
  const target = filters as Record<string, Value>
  const keys = options.only ?? Object.keys(filters)
  const defaults = Object.fromEntries(keys.map((k) => [k, { ...filters, ...options.defaults }[k as keyof F] as Value]))
  const page = route.name
  const owned = new Set(keys.map(nameOf))

  function apply(query: LocationQuery): void {
    for (const key of keys) {
      const raw = query[nameOf(key)]
      target[key] = typeof raw !== 'string' ? defaults[key] : raw === 'tous' ? null : parseValue(raw, defaults[key], !!options.numbers?.includes(key))
    }
  }
  const same = (query: LocationQuery) => {
    const mine = toQuery(target, defaults)
    return [...owned].every((name) => (typeof query[name] === 'string' ? query[name] : undefined) === mine[name])
  }

  if (keys.some((k) => typeof route.query[nameOf(k)] === 'string')) apply(route.query)

  let active = true
  onScopeDispose(() => (active = false))
  watch(
    () => toQuery(target, defaults),
    (mine) => {
      if (!active || route.name !== page || same(route.query)) return
      const others = Object.fromEntries(Object.entries(route.query).filter(([name]) => !owned.has(name)))
      void router.replace({ query: { ...others, ...mine }, hash: route.hash })
    },
    { deep: true },
  )
  watch(
    () => route.query,
    (query) => {
      if (!active || route.name !== page || same(query)) return
      apply(query)
      void load()
    },
  )
}

/**
 * Seule la dernière réponse compte : `const last = latest()`, puis `const current = last()` avant l'appel et
 * `if (!current()) return` après. Sur un réseau lent, une ancienne recherche ne remplace plus la nouvelle.
 */
export function latest(): () => () => boolean {
  let asked = 0
  return () => {
    const mine = ++asked
    return () => mine === asked
  }
}
