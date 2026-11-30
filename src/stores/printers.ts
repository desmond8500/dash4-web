import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { emailPrinters, type Printer } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

/** Imprimantes réseau, chargées une fois (rechargées après un réglage). */
export const usePrintersStore = defineStore('printers', () => {
  const printers = ref<Printer[]>([])
  let loading: Promise<void> | null = null

  function load(force = false): Promise<void> {
    if (loading && !force) return loading
    const auth = useAuthStore()
    loading = auth.canAny(['printing.print', 'printing.scan', 'printing.manage'])
      ? api.printers.list().then((list) => void (printers.value = list)).catch(() => undefined)
      : Promise.resolve()
    return loading
  }

  /** Imprimantes qui reçoivent les impressions par e-mail (vide sans `printing.print`). */
  const byEmail = computed(() => (useAuthStore().can('printing.print') ? emailPrinters(printers.value) : []))

  return { printers, byEmail, load }
})
