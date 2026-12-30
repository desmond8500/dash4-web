import { computed, ref } from 'vue'
import { ApiError, createApiClient, type PortalAccount } from '@dash4/shared'
import { API_URL } from '@/services/api'

/** Session de l'espace client : son propre jeton, sans aucun lien avec celui de l'ERP. */
const TOKEN_KEY = 'dash4.portal.token'

let expired: () => void = () => {}
export const onPortalExpired = (handler: () => void): void => {
  expired = handler
}

export const portalApi = createApiClient({
  baseUrl: API_URL,
  storage: {
    get: () => localStorage.getItem(TOKEN_KEY),
    set: (token) => (token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)),
  },
  onUnauthorized: () => {
    localStorage.removeItem(TOKEN_KEY)
    account.value = null
    expired()
  },
})

export const account = ref<PortalAccount | null>(null)
export const currency = computed(() => account.value?.currency ?? 'XOF')

/** Vrai si une session est ouverte ; relit le compte au premier appel. Une panne du serveur est relancée. */
export async function ensurePortalSession(): Promise<boolean> {
  if (account.value) return true
  if (!localStorage.getItem(TOKEN_KEY)) return false
  try {
    account.value = await portalApi.portal.me()
    return true
  } catch (e) {
    if (e instanceof ApiError && [401, 403].includes(e.status)) return false
    throw e
  }
}

export async function portalLogout(): Promise<void> {
  try {
    await portalApi.portal.logout()
  } catch {
    // Jeton déjà invalide ou réseau coupé : déconnecté quand même sur cet appareil
  }
  account.value = null
}
