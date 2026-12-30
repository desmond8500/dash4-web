<script setup lang="ts">
import { ref } from 'vue'
import Button from 'primevue/button'
import Textarea from 'primevue/textarea'
import type { PortalMessage } from '@dash4/shared'
import { formatDateTime } from '@/utils/clientRequests'

/** Échange sur un devis entre le client et l'équipe ; `asClient` : vu par le client. `send` renvoie vrai si le message est parti. */
const props = defineProps<{ messages: PortalMessage[]; asClient: boolean; send: (body: string) => Promise<boolean>; placeholder: string; readonly?: boolean }>()
const body = ref('')
const busy = ref(false)

async function submit(): Promise<void> {
  const text = body.value.trim()
  if (!text || busy.value) return
  busy.value = true
  if (await props.send(text)) body.value = ''
  busy.value = false
}
</script>

<template>
  <div class="thread">
    <div v-for="m in props.messages" :key="m.id" class="message" :class="{ mine: m.from_client === props.asClient }">
      <span class="muted">{{ m.author }} · {{ formatDateTime(m.created_at) }}</span>
      <p>{{ m.body }}</p>
    </div>
    <form v-if="!props.readonly" class="write" @submit.prevent="submit">
      <Textarea v-model="body" rows="3" auto-resize maxlength="3000" :placeholder="props.placeholder" :aria-label="props.placeholder" />
      <Button type="submit" label="Envoyer" icon="pi pi-send" size="small" :loading="busy" :disabled="!body.trim()" />
    </form>
  </div>
</template>

<style scoped>
.thread {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.message {
  max-width: 85%;
  padding: 0.625rem 0.875rem;
  border-radius: 12px;
  background: var(--p-content-hover-background);
}

.message.mine {
  align-self: flex-end;
  background: var(--p-highlight-background);
}

.message p {
  margin: 0.25rem 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.message .muted {
  font-size: 0.8rem;
}

.write {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.5rem;
}

.write textarea {
  width: 100%;
}
</style>
