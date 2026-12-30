<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Tag from 'primevue/tag'
import type { PortalProject } from '@dash4/shared'
import ProgressRing from '@/components/ProgressRing.vue'
import { apiErrorMessage } from '@/utils/errors'
import { fileSize, formatDate, periodLabel } from '@/utils/projects'
import { daysLabel, projectTag } from './portal'
import { portalApi } from './session'
import PortalFileButton from './PortalFileButton.vue'
import PortalInvoiceList from './PortalInvoiceList.vue'
import PortalQuoteList from './PortalQuoteList.vue'
import './portal.css'

const props = defineProps<{ id: string }>()
const project = ref<PortalProject | null>(null)
const error = ref<string | null>(null)

/** Systèmes par bâtiment, dans l'ordre reçu. */
const buildings = computed(() => {
  const groups = new Map<string, PortalProject['systems']>()
  for (const s of project.value?.systems ?? []) groups.set(s.building ?? '', [...(groups.get(s.building ?? '') ?? []), s])
  return [...groups].map(([name, systems]) => ({ name, systems }))
})

watch(() => props.id, async (id) => {
  project.value = null
  error.value = null
  try {
    project.value = await portalApi.portal.project(Number(id))
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}, { immediate: true })
</script>

<template>
  <div class="portal-page">
    <RouterLink :to="{ name: 'portal-home' }"><i class="pi pi-arrow-left" aria-hidden="true" /> Accueil</RouterLink>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <p v-else-if="!project" class="muted">Chargement…</p>
    <template v-else>
      <section class="portal-card head">
        <div class="grow">
          <Tag v-bind="projectTag(project.status)" />
          <h1>{{ project.name }}</h1>
          <p v-if="project.address" class="muted"><i class="pi pi-map-marker" aria-hidden="true" /> {{ project.address }}</p>
          <p v-if="periodLabel(project.start_date, project.end_date)" class="muted"><i class="pi pi-calendar" aria-hidden="true" /> {{ periodLabel(project.start_date, project.end_date) }}</p>
        </div>
        <ProgressRing v-if="project.progress !== null" :value="project.progress" label="Avancement" :size="104" />
      </section>

      <section v-if="project.interventions.length" class="portal-card">
        <h2>Prochaines interventions</h2>
        <ul class="portal-list"><li v-for="i in project.interventions" :key="`${i.from}-${i.to}`"><i class="pi pi-calendar" aria-hidden="true" /> {{ daysLabel(i.from, i.to) }}</li></ul>
        <p class="muted small">Dates prévues, qui peuvent changer.</p>
      </section>

      <section v-if="buildings.length" class="portal-card">
        <h2>Avancement par système</h2>
        <div v-for="b in buildings" :key="b.name" class="building">
          <h3 v-if="b.name">{{ b.name }}</h3>
          <div v-for="s in b.systems" :key="s.id" class="system">
            <span>{{ s.name }}</span>
            <ProgressBar :value="s.progress" :aria-label="`Avancement : ${s.name}`" />
          </div>
        </div>
      </section>

      <section v-if="project.reports.length" class="portal-card">
        <h2>Rapports d'intervention</h2>
        <ul class="portal-list">
          <li v-for="r in project.reports" :key="r.id">
            <div class="main"><span>{{ r.title }}</span><span class="muted">{{ r.type }} du {{ formatDate(r.date) }}</span></div>
            <PortalFileButton kind="reports" :id="r.id" :name="r.title" />
          </li>
        </ul>
      </section>

      <section v-if="project.reception_reports.length || project.documents.length" class="portal-card">
        <h2>PV et documents</h2>
        <ul class="portal-list">
          <li v-for="r in project.reception_reports" :key="`pv${r.id}`">
            <div class="main"><span>{{ r.title }}</span><span class="muted">PV de réception du {{ formatDate(r.date) }} · {{ r.status }}</span></div>
            <PortalFileButton kind="reception-reports" :id="r.id" :name="r.title" />
          </li>
          <li v-for="d in project.documents" :key="d.id">
            <div class="main"><span>{{ d.name }}</span><span class="muted">{{ fileSize(d.size) }} · {{ formatDate(d.date) }}</span></div>
            <PortalFileButton kind="documents" :id="d.id" :name="d.name" label="Télécharger" />
          </li>
        </ul>
      </section>

      <section v-if="project.quotes.length" class="portal-card">
        <h2>Devis</h2>
        <PortalQuoteList :quotes="project.quotes" />
      </section>
      <section v-if="project.invoices.length" class="portal-card">
        <h2>Factures</h2>
        <PortalInvoiceList :invoices="project.invoices" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.grow {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.head h1 {
  margin: 0.5rem 0;
}

.head p {
  margin: 0.25rem 0 0;
}

h3 {
  margin: 0.5rem 0;
  font-size: 0.95rem;
}

.building + .building {
  margin-top: 1rem;
}

.system {
  display: grid;
  grid-template-columns: minmax(8rem, 1fr) minmax(8rem, 2fr);
  align-items: center;
  gap: 1rem;
  padding: 0.375rem 0;
}

.small {
  margin: 0.5rem 0 0;
  font-size: 0.85rem;
}
</style>
