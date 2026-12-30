<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Badge from 'primevue/badge'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import type { PortalProject } from '@dash4/shared'
import ProgressRing from '@/components/ProgressRing.vue'
import { apiErrorMessage } from '@/utils/errors'
import { fileSize, formatDate, periodLabel } from '@/utils/projects'
import { equipmentStatusSeverity } from '@/utils/site'
import { daysLabel, projectTag } from './portal'
import { portalApi } from './session'
import PortalFileButton from './PortalFileButton.vue'
import PortalInvoiceList from './PortalInvoiceList.vue'
import PortalQuoteList from './PortalQuoteList.vue'
import './portal.css'

const props = defineProps<{ id: string }>()
const project = ref<PortalProject | null>(null)
const error = ref<string | null>(null)
const route = useRoute()
const router = useRouter()

/** Toutes les sections restent affichées, même vides : le client sait où trouver chaque chose. */
const tabs = computed(() => {
  const p = project.value
  return [
    { value: 'avancement', label: 'Avancement', count: 0 },
    { value: 'rapports', label: 'Rapports', count: p?.reports.length ?? 0 },
    { value: 'documents', label: 'PV et documents', count: (p?.reception_reports.length ?? 0) + (p?.documents.length ?? 0) },
    { value: 'devis', label: 'Devis', count: p?.quotes.length ?? 0 },
    { value: 'factures', label: 'Factures', count: p?.invoices.length ?? 0 },
  ]
})
/** Onglet gardé dans l'adresse : le retour depuis un devis rouvre le même. */
const tab = computed({
  get: () => tabs.value.find((t) => t.value === route.query.onglet)?.value ?? 'avancement',
  set: (value) => void router.replace({ query: { ...route.query, onglet: value } }),
})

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

      <section class="portal-card tabs-card">
        <Tabs v-model:value="tab" scrollable>
          <TabList aria-label="Sections du projet">
            <Tab v-for="t in tabs" :key="t.value" :value="t.value">{{ t.label }} <Badge v-if="t.count" :value="t.count" severity="secondary" /></Tab>
          </TabList>
          <TabPanels>
            <TabPanel value="avancement">
            <section v-if="project.interventions.length" class="block">
              <h2>Prochaines interventions</h2>
              <ul class="portal-list"><li v-for="i in project.interventions" :key="`${i.from}-${i.to}`"><i class="pi pi-calendar" aria-hidden="true" /> {{ daysLabel(i.from, i.to) }}</li></ul>
              <p class="muted small">Dates prévues, qui peuvent changer.</p>
            </section>
            <section v-if="buildings.length" class="block">
              <h2>Systèmes installés</h2>
              <div v-for="b in buildings" :key="b.name" class="building">
                <h3 v-if="b.name">{{ b.name }}</h3>
                <div v-for="s in b.systems" :key="s.id" class="system">
                  <div class="system-head">
                    <h4>{{ s.name }}</h4>
                    <ProgressBar :value="s.progress" :aria-label="`Avancement : ${s.name}`" />
                  </div>
                  <table v-if="s.equipment?.length" class="equipment" :aria-label="`Équipements : ${s.name}`">
                    <thead><tr><th>Équipement</th><th class="wide">Emplacement</th><th class="qty">Quantité</th><th>État</th></tr></thead>
                    <tbody>
                      <tr v-for="e in s.equipment" :key="e.id">
                        <td :class="{ secondary: e.secondary }">{{ e.name }}<div v-if="e.model" class="muted model">{{ e.model }}</div><div v-if="e.location" class="muted model narrow">{{ e.location }}</div></td>
                        <td class="wide">{{ e.location ?? '—' }}</td>
                        <td class="qty">{{ e.quantity }}</td>
                        <td class="state"><Tag :value="e.status.label" :severity="equipmentStatusSeverity(e.status.value)" /></td>
                      </tr>
                    </tbody>
                  </table>
                  <p v-else-if="s.equipment" class="muted small">Aucun équipement saisi pour le moment.</p>
                </div>
              </div>
            </section>
              <p v-if="!project.interventions.length && !buildings.length" class="muted">Aucune intervention prévue ni système saisi pour le moment.</p>
            </TabPanel>
            <TabPanel value="rapports">
              <ul v-if="project.reports.length" class="portal-list">
                <li v-for="r in project.reports" :key="r.id">
                  <div class="main"><span>{{ r.title }}</span><span class="muted">{{ r.type }} du {{ formatDate(r.date) }}</span></div>
                  <PortalFileButton kind="reports" :id="r.id" :name="r.title" />
                </li>
              </ul>
              <p v-else class="muted">Aucun rapport d'intervention publié pour le moment.</p>
            </TabPanel>
            <TabPanel value="documents">
              <ul v-if="project.reception_reports.length || project.documents.length" class="portal-list">
                <li v-for="r in project.reception_reports" :key="`pv${r.id}`">
                  <div class="main"><span>{{ r.title }}</span><span class="muted">PV de réception du {{ formatDate(r.date) }} · {{ r.status }}</span></div>
                  <PortalFileButton kind="reception-reports" :id="r.id" :name="r.title" />
                </li>
                <li v-for="d in project.documents" :key="d.id">
                  <div class="main"><span>{{ d.name }}</span><span class="muted">{{ fileSize(d.size) }} · {{ formatDate(d.date) }}</span></div>
                  <PortalFileButton kind="documents" :id="d.id" :name="d.name" label="Télécharger" />
                </li>
              </ul>
              <p v-else class="muted">Aucun PV ni document publié pour le moment.</p>
            </TabPanel>
            <TabPanel value="devis">
              <PortalQuoteList v-if="project.quotes.length" :quotes="project.quotes" />
              <p v-else class="muted">Aucun devis pour ce projet.</p>
            </TabPanel>
            <TabPanel value="factures">
              <PortalInvoiceList v-if="project.invoices.length" :invoices="project.invoices" />
              <p v-else class="muted">Aucune facture publiée pour ce projet.</p>
            </TabPanel>
          </TabPanels>
        </Tabs>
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

.tabs-card {
  padding: 0.25rem 1.25rem 0.5rem;
}

.tabs-card :deep(.p-tabpanels) {
  padding: 1.25rem 0 0.75rem;
}

.block + .block {
  margin-top: 1.75rem;
}

.building + .building {
  margin-top: 1rem;
}

.system + .system {
  margin-top: 1.5rem;
}

.system-head {
  display: grid;
  grid-template-columns: minmax(8rem, 1fr) minmax(8rem, 1fr);
  align-items: center;
  gap: 1rem;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  background: var(--p-content-hover-background);
}

h4 {
  margin: 0;
  font-size: 1rem;
  overflow-wrap: anywhere;
}

.equipment {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9375rem;
}

.equipment th,
.equipment td {
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--p-content-border-color);
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.equipment th {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  overflow-wrap: normal;
}

.equipment .qty {
  width: 6rem;
  text-align: right;
}

.equipment .secondary {
  padding-left: 1.75rem;
}

.equipment .state {
  white-space: nowrap;
  overflow-wrap: normal;
}

.narrow {
  display: none;
}

.model {
  font-size: 0.8125rem;
}

@media (max-width: 560px) {
  .equipment {
    font-size: 0.875rem;
  }

  .equipment th,
  .equipment td {
    padding: 0.5rem 0.375rem;
  }

  .equipment .qty {
    width: auto;
  }

  .wide {
    display: none;
  }

  .narrow {
    display: block;
  }

  .system-head {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }

  .equipment .secondary {
    padding-left: 1rem;
  }
}

.small {
  margin: 0.5rem 0 0;
  font-size: 0.85rem;
}
</style>
