<script setup lang="ts">
import { computed } from 'vue'
import type { Purchase, PurchaseEmailDocument, QuoteSendPayload } from '@dash4/shared'
import { api } from '@/services/api'
import DocumentEmailDialog from '@/components/DocumentEmailDialog.vue'
import { pdfName } from '@/utils/pdfNames'

/** Envoi au fournisseur : la demande de prix (PDF sans prix) ou le bon de commande. */
const props = defineProps<{ purchase: Purchase; document: PurchaseEmailDocument }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ sent: [purchase: Purchase] }>()

const isRequest = computed(() => props.document === 'price_request')
const names = computed(() => [props.purchase.project?.name, props.purchase.title, props.purchase.provider?.name])
const attachmentName = computed(() =>
  isRequest.value
    ? pdfName(props.purchase.price_requested_at, 'Demande de prix', names.value)
    : pdfName(props.purchase.ordered_at, 'Bon de commande', names.value),
)

async function submit(payload: QuoteSendPayload): Promise<void> {
  const { attach_proposal: _proposal, document: _document, ...rest } = payload
  emit('sent', await api.purchases.send(props.purchase.id, { ...rest, document: props.document }))
}
</script>

<template>
  <DocumentEmailDialog
    v-model:visible="visible"
    :header="isRequest ? `Envoyer la demande de prix ${props.purchase.price_request_number ?? ''}` : `Envoyer le bon de commande ${props.purchase.number}`"
    :attachments="[attachmentName]"
    :load="() => api.purchases.emailDraft(props.purchase.id, props.document)"
    :submit="submit"
    :documents="{ type: 'purchases', id: props.purchase.id, of: 'de l’achat' }"
    :proposal="null"
  />
</template>
