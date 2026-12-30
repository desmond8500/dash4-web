<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Tag from 'primevue/tag'
import type { PortalOverview } from '@dash4/shared'
import { apiErrorMessage } from '@/utils/errors'
import { periodLabel } from '@/utils/projects'
import { projectTag } from './portal'
import { account, portalApi } from './session'
import PortalInvoiceList from './PortalInvoiceList.vue'
import PortalQuoteList from './PortalQuoteList.vue'
import './portal.css'

const data = ref<PortalOverview | null>(null)
const error = ref<string | null>(null)

async function load(): Promise<void> {
  error.value = null
  try {
    data.value = await portalApi.portal.overview()
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}
onMounted(load)
</script>

<template>
  <div class="portal-page">
    <h1>Bonjour {{ account?.name }}</h1>
    <Message v-if="error" severity="error" :closable="false">{{ error }} <Button label="Réessayer" text size="small" @click="load" /></Message>
    <p v-else-if="!data" class="muted">Chargement…</p>
    <template v-else>
      <section class="portal-card">
        <h2>Mes projets</h2>
        <p v-if="!data.projects.length" class="muted">Aucun projet à suivre pour le moment.</p>
        <ul v-else class="portal-list">
          <li v-for="p in data.projects" :key="p.id">
            <div class="main">
              <RouterLink :to="{ name: 'portal-project', params: { id: p.id } }">{{ p.name }}</RouterLink>
              <span class="muted">{{ periodLabel(p.start_date, p.end_date) }}</span>
            </div>
            <Tag v-bind="projectTag(p.status)" />
            <ProgressBar v-if="p.progress !== null" :value="p.progress" class="progress" :aria-label="`Avancement de ${p.name}`" />
          </li>
        </ul>
      </section>
      <section class="portal-card">
        <h2>Mes devis</h2>
        <p v-if="!data.quotes.length" class="muted">Aucun devis.</p>
        <PortalQuoteList v-else :quotes="data.quotes" />
      </section>
      <section v-if="data.invoices.length" class="portal-card">
        <h2>Mes factures</h2>
        <PortalInvoiceList :invoices="data.invoices" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.progress {
  flex: 0 1 12rem;
  min-width: 8rem;
}
</style>
