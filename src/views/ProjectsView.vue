<script setup lang="ts">
import { latest, useListQuery } from '@/composables/useListQuery'
import RowLink from '@/components/RowLink.vue'
import PageHero from '@/components/PageHero.vue'
import StatTile from '@/components/StatTile.vue'
import ViewModeToggle from '@/components/ViewModeToggle.vue'
import CardGrid from '@/components/CardGrid.vue'
import { useViewMode } from '@/composables/useViewMode'
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import DataTable, { type DataTablePageEvent, type DataTableRowClickEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import SelectButton from 'primevue/selectbutton'
import ToggleButton from 'primevue/togglebutton'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { ApiError } from '@dash4/shared'
import type { Project, ProjectFilters } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import ClientLogo from '@/components/ClientLogo.vue'
import ProjectFormDialog from '@/components/ProjectFormDialog.vue'
import { childrenInScope, nestedProjects, periodLabel, projectStatusSeverity } from '@/utils/projects'

const viewMode = useViewMode('projects')
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()

type Scope = 'active' | 'completed' | 'all'

const projects = ref<Project[]>([])
const total = ref(0)
const loading = ref(false)
const filters = reactive({ scope: 'active' as Scope, search: '', mine: false, favorite: false, page: 1, per_page: 25 })
useListQuery(filters, () => load())
const last = latest()
const dialogOpen = ref(false)

const scopes = [
  { value: 'active', label: 'En cours et à venir' },
  { value: 'completed', label: 'Terminés' },
  { value: 'all', label: 'Tous' },
]

function scopeFilters(scope: Scope): ProjectFilters {
  if (scope === 'active') return { active: true }
  if (scope === 'completed') return { status: 'completed,cancelled' }
  return {}
}

async function load(): Promise<void> {
  loading.value = true
  const current = last()
  try {
    const result = await api.projects.list({
      ...scopeFilters(filters.scope),
      search: filters.search || undefined,
      manager: filters.mine ? 'me' : undefined,
      favorite: filters.favorite || undefined,
      // Sous-projets listés sous leur parent (liste à plat pendant une recherche ou un filtre personnel)
      ...(nestedProjects(filters) ? { top_level: true, include: 'children' } : {}),
      page: filters.page,
      per_page: filters.per_page,
    })
    if (!current()) return
    projects.value = result.data
    total.value = result.meta.total
  } catch (e) {
    if (!current()) return
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: e instanceof ApiError ? e.message : undefined, life: 5000 })
  } finally {
    if (current()) loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => filters.search,
  () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      filters.page = 1
      void load()
    }, 300)
  },
)
watch(
  () => [filters.scope, filters.mine, filters.favorite],
  () => {
    filters.page = 1
    void load()
  },
)

function onPage(event: DataTablePageEvent): void {
  filters.page = event.page + 1
  filters.per_page = event.rows
  void load()
}

function open(event: DataTableRowClickEvent): void {
  void router.push({ name: 'project', params: { id: (event.data as Project).id } })
}

function onSaved(project: Project): void {
  toast.add({ severity: 'success', summary: 'Projet créé', detail: project.name, life: 3000 })
  void router.push({ name: 'project', params: { id: project.id } })
}

// Chiffres de l'en-tête : un appel léger par statut (seul le total est lu)
const stats = reactive({ in_progress: null as number | null, planned: 0, on_hold: 0, completed: 0 })
async function loadStats(): Promise<void> {
  const count = async (status: string) => (await api.projects.list({ status, per_page: 1, page: 1 })).meta.total
  try {
    const [inProgress, planned, onHold, completed] = await Promise.all([count('in_progress'), count('planned'), count('on_hold'), count('completed')])
    Object.assign(stats, { in_progress: inProgress, planned, on_hold: onHold, completed })
  } catch {
    // chiffres facultatifs : la liste reste utilisable
  }
}

onMounted(() => {
  void load()
  void loadStats()
})
</script>

<template>
  <div class="page">
    <PageHero title="Projets" subtitle="De la demande à la réception : suivez vos projets et vos chantiers." icon="pi pi-briefcase" illustration="site">
      <template #actions>
        <ViewModeToggle v-model="viewMode" class="view-toggle" />
        <Button v-if="auth.can('projects.create')" label="Nouveau projet" icon="pi pi-plus" @click="dialogOpen = true" />
      </template>
      <template v-if="stats.in_progress !== null" #stats>
        <StatTile :value="stats.in_progress" label="En cours" icon="pi pi-play-circle" clickable :active="filters.scope === 'active'" @click="filters.scope = 'active'" />
        <StatTile :value="stats.planned" label="À venir" icon="pi pi-calendar" tone="blue" />
        <StatTile :value="stats.on_hold" label="En pause" icon="pi pi-pause-circle" :tone="stats.on_hold ? 'orange' : 'green'" />
        <StatTile :value="stats.completed" label="Terminés" icon="pi pi-check-circle" tone="purple" clickable :active="filters.scope === 'completed'" @click="filters.scope = 'completed'" />
      </template>
    </PageHero>

    <div class="filters">
      <SelectButton v-model="filters.scope" :options="scopes" option-label="label" option-value="value" :allow-empty="false" />
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="filters.search" placeholder="Projet, client, adresse" />
      </IconField>
      <ToggleButton v-model="filters.mine" on-label="Mes projets" off-label="Mes projets" on-icon="pi pi-user" off-icon="pi pi-user" />
      <ToggleButton v-model="filters.favorite" on-label="Favoris" off-label="Favoris" on-icon="pi pi-star-fill" off-icon="pi pi-star" />
    </div>

    <CardGrid
      v-if="viewMode === 'cards'"
      :items="projects"
      :loading="loading"
      lazy
      :total="total"
      :rows="filters.per_page" :first="(filters.page - 1) * filters.per_page"
      empty-text="Aucun projet."
      @open="(p) => router.push({ name: 'project', params: { id: p.id } })"
      @page="onPage"
    >
      <template #card="{ item }">
        <div class="card-head">
          <ClientLogo :name="item.name" :url="item.logo_url" :size="44" />
          <div>
            <RouterLink v-if="item.parent" :to="{ name: 'project', params: { id: item.parent.id } }" class="parent-chip" title="Projet parent" @click.stop><i class="pi pi-sitemap" aria-hidden="true" /> {{ item.parent.name }}</RouterLink>
            <span class="card-title"><i v-if="item.is_favorite" class="pi pi-star-fill favorite" aria-label="Favori" role="img" /> {{ item.name }}</span>
            <span v-if="item.client" class="card-sub">{{ item.client.name }}</span>
          </div>
        </div>
        <ul v-if="childrenInScope(item.children, filters.scope).length" class="children">
          <li v-for="c in childrenInScope(item.children, filters.scope)" :key="c.id">
            <RouterLink :to="{ name: 'project', params: { id: c.id } }" @click.stop>
              <i class="pi pi-angle-right" aria-hidden="true" />
              <span class="child-name">{{ c.name }}</span>
            </RouterLink>
            <Tag :value="c.status.label" :severity="projectStatusSeverity(c.status.value)" class="child-tag" />
          </li>
        </ul>
        <div class="card-meta">
          <span><i class="pi pi-user" aria-hidden="true" /> {{ item.manager?.full_name ?? 'Pas de chef de projet' }}</span>
          <span v-if="periodLabel(item.start_date, item.end_date)"><i class="pi pi-calendar" aria-hidden="true" /> {{ periodLabel(item.start_date, item.end_date) }}</span>
        </div>
        <div class="card-foot">
          <Tag :value="item.status.label" :severity="projectStatusSeverity(item.status.value)" />
          <span class="muted" title="Notes"><i class="pi pi-comment" aria-hidden="true" /> {{ item.notes_count ?? 0 }}</span>
          <span class="muted" title="Documents"><i class="pi pi-paperclip" aria-hidden="true" /> {{ item.documents_count ?? 0 }}</span>
        </div>
      </template>
    </CardGrid>
    <DataTable
      v-else
      :value="projects"
      :loading="loading"
      lazy
      paginator
      :rows="filters.per_page" :first="(filters.page - 1) * filters.per_page"
      :total-records="total"
      :rows-per-page-options="[25, 50, 100]"
      data-key="id"
      striped-rows
      row-hover
      class="clickable"
      @page="onPage"
      @row-click="open"
    >
      <template #empty>Aucun projet.</template>
      <Column header="Projet">
        <template #body="{ data }">
          <div class="identity">
            <ClientLogo :name="data.name" :url="data.logo_url" :size="36" />
            <div class="name">
              <strong>
                <i v-if="data.is_favorite" class="pi pi-star-fill favorite" aria-label="Favori" role="img" />
                <RowLink :to="{ name: 'project', params: { id: data.id } }">{{ data.name }}</RowLink>
              </strong>
              <span class="muted">{{ data.client?.name }}</span>
              <RouterLink v-if="data.parent" :to="{ name: 'project', params: { id: data.parent.id } }" class="parent-chip" title="Projet parent" @click.stop><i class="pi pi-sitemap" aria-hidden="true" /> {{ data.parent.name }}</RouterLink>
              <span v-else-if="data.children_count && !data.children" class="muted small"><i class="pi pi-sitemap" aria-hidden="true" /> {{ data.children_count }} sous-projet{{ data.children_count > 1 ? 's' : '' }}</span>
              <!-- Sous-projets listés dans leur projet parent -->
              <ul v-if="childrenInScope(data.children, filters.scope).length" class="children">
                <li v-for="c in childrenInScope(data.children, filters.scope)" :key="c.id">
                  <RouterLink :to="{ name: 'project', params: { id: c.id } }" @click.stop>
                    <i class="pi pi-angle-right" aria-hidden="true" />
                    <span class="child-name">{{ c.name }}</span>
                  </RouterLink>
                  <Tag :value="c.status.label" :severity="projectStatusSeverity(c.status.value)" class="child-tag" />
                  <span v-if="c.client && c.client.id !== data.client?.id" class="muted small">{{ c.client.name }}</span>
                  <i v-if="c.client_branding" class="pi pi-id-card muted" title="Documents au nom du client du projet parent" />
                </li>
              </ul>
            </div>
          </div>
        </template>
      </Column>
      <Column header="Statut" style="width: 9rem">
        <template #body="{ data }">
          <Tag :value="data.status.label" :severity="projectStatusSeverity(data.status.value)" />
        </template>
      </Column>
      <Column header="Chef de projet" style="width: 11rem">
        <template #body="{ data }">{{ data.manager?.full_name ?? '—' }}</template>
      </Column>
      <Column header="Période" style="width: 15rem">
        <template #body="{ data }">
          <span class="muted">{{ periodLabel(data.start_date, data.end_date) || '—' }}</span>
        </template>
      </Column>
      <Column header="" style="width: 8rem">
        <template #body="{ data }">
          <span class="counts muted">
            <span title="Notes"><i class="pi pi-comment" aria-hidden="true" /> {{ data.notes_count ?? 0 }}</span>
            <span title="Documents"><i class="pi pi-paperclip" aria-hidden="true" /> {{ data.documents_count ?? 0 }}</span>
          </span>
        </template>
      </Column>
    </DataTable>

    <ProjectFormDialog v-model:visible="dialogOpen" :project="null" @saved="onSaved" />
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  align-items: center;
}

.identity {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.name {
  display: flex;
  flex-direction: column;
}

.children {
  list-style: none;
  margin: 0.35rem 0 0;
  padding: 0 0 0 0.25rem;
  border-left: 2px solid var(--p-content-border-color);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.children li {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
  font-size: 0.875rem;
}

.children a {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.child-tag {
  font-size: 0.75rem;
  padding: 0.05rem 0.4rem;
}

.favorite {
  color: var(--p-yellow-500);
  margin-right: 0.25rem;
}

.counts {
  display: flex;
  gap: 0.75rem;
  font-size: 0.85rem;
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}
</style>
