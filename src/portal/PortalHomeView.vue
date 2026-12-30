<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Tag from 'primevue/tag'
import type { PortalOverview } from '@dash4/shared'
import { apiErrorMessage } from '@/utils/errors'
import { periodLabel } from '@/utils/projects'
import { projectTag, quotesByProject } from './portal'
import { account, portalApi } from './session'
import PortalInvoiceList from './PortalInvoiceList.vue'
import PortalQuoteList from './PortalQuoteList.vue'
import './portal.css'

const data = ref<PortalOverview | null>(null)
const error = ref<string | null>(null)
const quoteGroups = computed(() => quotesByProject(data.value?.quotes ?? []))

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
        <div v-for="g in quoteGroups" :key="g.project?.id ?? 0" class="group">
          <h3 v-if="g.project || quoteGroups.length > 1">
            <RouterLink v-if="g.project && g.project.visible !== false" :to="{ name: 'portal-project', params: { id: g.project.id } }">{{ g.project.name }}</RouterLink>
            <template v-else>{{ g.project?.name ?? 'Autres devis' }}</template>
            <span class="muted">{{ g.quotes.length }} devis</span>
          </h3>
          <PortalQuoteList :quotes="g.quotes" />
        </div>
      </section>
      <section v-if="data.invoices.length" class="portal-card">
        <h2>Mes factures</h2>
        <PortalInvoiceList :invoices="data.invoices" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.group + .group {
  margin-top: 1rem;
}

h3 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.75rem;
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  background: var(--p-content-hover-background);
  font-size: 1rem;
  overflow-wrap: anywhere;
}

h3 .muted {
  font-size: 0.8125rem;
  font-weight: 500;
}

.progress {
  flex: 0 1 12rem;
  min-width: 8rem;
}
</style>
