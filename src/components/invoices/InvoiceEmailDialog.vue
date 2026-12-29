<script setup lang="ts">
import { computed } from 'vue'
import type { Invoice, QuoteSendPayload } from '@dash4/shared'
import { api } from '@/services/api'
import DocumentEmailDialog from '@/components/DocumentEmailDialog.vue'
import { invoicePdfName } from '@/utils/pdfNames'

/** Envoi d'une facture émise par e-mail, PDF joint. */
const props = defineProps<{ invoice: Invoice }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ sent: [invoice: Invoice] }>()

const attachmentName = computed(() => invoicePdfName(props.invoice))

async function submit(payload: QuoteSendPayload): Promise<void> {
  emit('sent', await api.invoices.send(props.invoice.id, payload))
}
</script>

<template>
  <DocumentEmailDialog
    v-model:visible="visible"
    :header="`Envoyer la facture ${props.invoice.number}`"
    :attachments="[attachmentName]"
    :load="() => api.invoices.emailDraft(props.invoice.id)"
    :submit="submit"
    :documents="{ type: 'invoices', id: props.invoice.id, of: 'de la facture' }"
    :proposal="null"
  />
</template>
