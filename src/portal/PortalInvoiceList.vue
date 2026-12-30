<script setup lang="ts">
import Tag from 'primevue/tag'
import { formatMoney, type PortalInvoiceRow } from '@dash4/shared'
import { formatDate } from '@/utils/projects'
import { invoiceTag } from './portal'
import { currency } from './session'
import PortalFileButton from './PortalFileButton.vue'

const props = defineProps<{ invoices: PortalInvoiceRow[] }>()
</script>

<template>
  <ul class="portal-list">
    <li v-for="i in props.invoices" :key="i.id">
      <div class="main">
        <span>{{ i.title }}</span>
        <span class="muted">Facture {{ i.number }} du {{ formatDate(i.issued_at) }}<template v-if="i.due_at && i.remaining_amount"> · échéance {{ formatDate(i.due_at) }}</template></span>
      </div>
      <Tag v-bind="invoiceTag(i.status)" />
      <span class="amount">
        <strong>{{ formatMoney(i.total, currency) }}</strong>
        <span v-if="i.remaining_amount && i.remaining_amount < i.total" class="muted">reste {{ formatMoney(i.remaining_amount, currency) }}</span>
      </span>
      <PortalFileButton kind="invoices" :id="i.id" :name="`Facture ${i.number}`" />
    </li>
  </ul>
</template>
