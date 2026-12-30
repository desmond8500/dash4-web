<script setup lang="ts">
import { ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import type { PortalMessage } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import MessageThread from './MessageThread.vue'

/** Questions du client sur un devis, posées dans son espace, et réponses de l'équipe (le client les voit). */
const props = defineProps<{ quoteId: number; canReply: boolean }>()
const toast = useToast()
const messages = ref<PortalMessage[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

watch(() => props.quoteId, async (id) => {
  loading.value = true
  error.value = null
  try {
    messages.value = await api.clientPortal.messages(id)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}, { immediate: true })

async function reply(body: string): Promise<boolean> {
  try {
    messages.value = await api.clientPortal.reply(props.quoteId, body)
    toast.add({ severity: 'success', summary: 'Réponse envoyée au client', life: 3000 })
    return true
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Réponse non envoyée', detail: apiErrorMessage(e), life: 6000 })
    return false
  }
}
</script>

<template>
  <p v-if="error" class="muted">{{ error }}</p>
  <template v-else>
    <p class="muted">Le client voit ces messages dans son espace. Pour une remarque interne, utilisez les commentaires.</p>
    <p v-if="!loading && !messages.length" class="muted">Aucune question du client.</p>
    <MessageThread :messages="messages" :as-client="false" :send="reply" placeholder="Répondre au client…" :readonly="!props.canReply" />
  </template>
</template>
