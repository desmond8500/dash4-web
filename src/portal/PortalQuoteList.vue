<script setup lang="ts">
import Badge from 'primevue/badge'
import Tag from 'primevue/tag'
import { formatMoney, type PortalQuoteRow } from '@dash4/shared'
import { formatDate } from '@/utils/projects'
import { quoteTag } from './portal'
import { currency } from './session'
import PortalFileButton from './PortalFileButton.vue'

const props = defineProps<{ quotes: PortalQuoteRow[] }>()
</script>

<template>
  <ul class="portal-list">
    <li v-for="q in props.quotes" :key="q.id">
      <div class="main">
        <RouterLink :to="{ name: 'portal-quote', params: { id: q.id } }">{{ q.title }}</RouterLink>
        <span class="muted">Devis {{ q.number }} du {{ formatDate(q.issued_at) }}<template v-if="q.project"> · {{ q.project.name }}</template></span>
      </div>
      <Badge v-if="q.unread" :value="`${q.unread} réponse${q.unread > 1 ? 's' : ''}`" severity="danger" />
      <Tag v-bind="quoteTag(q.status)" />
      <strong class="amount">{{ formatMoney(q.total, currency) }}</strong>
      <PortalFileButton kind="quotes" :id="q.id" :name="`Devis ${q.number}`" />
    </li>
  </ul>
</template>
