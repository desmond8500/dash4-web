<script setup lang="ts">
import { latest, useListQuery } from '@/composables/useListQuery'
import RowLink from '@/components/RowLink.vue'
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
import Select from 'primevue/select'
import ToggleButton from 'primevue/togglebutton'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { ApiError, CLIENT_STATUS_LABELS, CLIENT_TYPE_LABELS } from '@dash4/shared'
import type { Client, ClientStatus, ClientType } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import ClientFormDialog from '@/components/ClientFormDialog.vue'
import ClientLogo from '@/components/ClientLogo.vue'
import { statusSeverity } from '@/utils/clients'
import PageHero from '@/components/PageHero.vue'
import StatTile from '@/components/StatTile.vue'

const viewMode = useViewMode('clients')
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()

const clients = ref<Client[]>([])
const total = ref(0)
const loading = ref(false)
const filters = reactive({
  search: '',
  type: null as ClientType | null,
  status: null as ClientStatus | null,
  favorite: false,
  page: 1,
  per_page: 25,
})
useListQuery(filters, () => load())
const last = latest()
const dialogOpen = ref(false)

// Chiffres de l'en-tête : un appel léger par statut (seul le total est lu), cliquables pour filtrer
const stats = reactive({ active: null as number | null, prospect: null as number | null, inactive: null as number | null, favorite: null as number | null })
async function loadStats(): Promise<void> {
  const count = async (params: Parameters<typeof api.clients.list>[0]) => (await api.clients.list({ ...params, per_page: 1, page: 1 })).meta.total
  try {
    const [active, prospect, inactive, favorite] = await Promise.all([
      count({ status: 'active' }),
      count({ status: 'prospect' }),
      count({ status: 'inactive' }),
      count({ favorite: true }),
    ])
    Object.assign(stats, { active, prospect, inactive, favorite })
  } catch {
    // chiffres facultatifs : la liste reste utilisable
  }
}
function filterStatus(status: ClientStatus): void {
  filters.favorite = false
  filters.status = filters.status === status ? null : status
}
function filterFavorite(): void {
  filters.status = null
  filters.favorite = !filters.favorite
}

const typeOptions = [
  { label: 'Tous les types', value: null },
  ...Object.entries(CLIENT_TYPE_LABELS).map(([value, label]) => ({ value, label })),
]
const statusOptions = [
  { label: 'Tous les statuts', value: null },
  ...Object.entries(CLIENT_STATUS_LABELS).map(([value, label]) => ({ value, label })),
]

async function load(): Promise<void> {
  loading.value = true
  const current = last()
  try {
    const result = await api.clients.list({
      search: filters.search || undefined,
      type: filters.type ?? undefined,
      status: filters.status ?? undefined,
      favorite: filters.favorite || undefined,
      page: filters.page,
      per_page: filters.per_page,
    })
    if (!current()) return
    clients.value = result.data
    total.value = result.meta.total
  } catch (e) {
    if (!current()) return
    toast.add({
      severity: 'error',
      summary: 'Chargement impossible',
      detail: e instanceof ApiError ? e.message : undefined,
      life: 5000,
    })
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
  () => [filters.type, filters.status, filters.favorite],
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
  void router.push({ name: 'client', params: { id: (event.data as Client).id } })
}

function onSaved(client: Client): void {
  toast.add({ severity: 'success', summary: 'Client créé', detail: client.name, life: 3000 })
  void router.push({ name: 'client', params: { id: client.id } })
}

function onLogoFailed(message: string): void {
  toast.add({ severity: 'warn', summary: 'Client enregistré, mais pas son logo', detail: message, life: 6000 })
}

onMounted(() => {
  void load()
  void loadStats()
})
</script>

<template>
  <div class="page">
    <PageHero title="Clients" subtitle="Retrouvez vos clients, leurs contacts et le suivi de leurs opérations." icon="pi pi-building" illustration="team">
      <template #actions>
        <ViewModeToggle v-model="viewMode" class="view-toggle" />
        <Button v-if="auth.can('clients.create')" label="Nouveau client" icon="pi pi-plus" @click="dialogOpen = true" />
      </template>
      <template v-if="stats.active !== null" #stats>
        <StatTile :value="stats.active" label="Clients actifs" icon="pi pi-building" clickable :active="filters.status === 'active'" @click="filterStatus('active')" />
        <StatTile :value="stats.prospect ?? 0" label="Prospects" icon="pi pi-compass" tone="blue" clickable :active="filters.status === 'prospect'" @click="filterStatus('prospect')" />
        <StatTile :value="stats.favorite ?? 0" label="Favoris" icon="pi pi-star" tone="gold" clickable :active="filters.favorite" @click="filterFavorite" />
        <StatTile :value="stats.inactive ?? 0" label="Inactifs" icon="pi pi-moon" tone="purple" clickable :active="filters.status === 'inactive'" @click="filterStatus('inactive')" />
      </template>
    </PageHero>

    <div class="filters">
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="filters.search" placeholder="Rechercher un client" />
      </IconField>
      <Select v-model="filters.type" aria-label="Type de client" :options="typeOptions" option-label="label" option-value="value" placeholder="Tous les types" />
      <Select v-model="filters.status" aria-label="Statut" :options="statusOptions" option-label="label" option-value="value" placeholder="Tous les statuts" />
      <ToggleButton v-model="filters.favorite" on-label="Favoris" off-label="Favoris" on-icon="pi pi-star-fill" off-icon="pi pi-star" />
    </div>

    <CardGrid
      v-if="viewMode === 'cards'"
      :items="clients"
      :loading="loading"
      lazy
      :total="total"
      :rows="filters.per_page" :first="(filters.page - 1) * filters.per_page"
      empty-text="Aucun client."
      @open="(c) => router.push({ name: 'client', params: { id: c.id } })"
      @page="onPage"
    >
      <template #card="{ item }">
        <div class="card-head">
          <ClientLogo :name="item.name" :url="item.logo_url" :size="44" />
          <div>
            <span class="card-title"><i v-if="item.is_favorite" class="pi pi-star-fill favorite" aria-label="Favori" role="img" /> {{ item.name }}</span>
            <span class="card-sub">{{ item.type.label }}</span>
          </div>
        </div>
        <div class="card-meta">
          <span v-if="item.address"><i class="pi pi-map-marker" aria-hidden="true" /> {{ item.address }}</span>
          <span v-if="item.phones?.[0]"><i class="pi pi-phone" aria-hidden="true" /> {{ item.phones[0].number }}</span>
          <span v-if="item.emails?.[0]"><i class="pi pi-envelope" aria-hidden="true" /> {{ item.emails[0].address }}</span>
        </div>
        <div class="card-foot">
          <Tag :value="item.status.label" :severity="statusSeverity(item.status.value)" />
          <span class="muted"><i class="pi pi-users" aria-hidden="true" /> {{ item.contacts_count ?? 0 }}</span>
        </div>
      </template>
    </CardGrid>
    <DataTable
      v-else
      :value="clients"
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
      <template #empty>Aucun client.</template>

      <Column header="Nom">
        <template #body="{ data }">
          <div class="identity">
            <ClientLogo :name="data.name" :url="data.logo_url" :size="36" />
            <div class="name">
              <strong>
                <i v-if="data.is_favorite" class="pi pi-star-fill favorite" aria-label="Favori" role="img" />
                <RowLink :to="{ name: 'client', params: { id: data.id } }">{{ data.name }}</RowLink>
              </strong>
              <span class="muted">{{ data.address }}</span>
            </div>
          </div>
        </template>
      </Column>
      <Column header="Type">
        <template #body="{ data }">{{ data.type.label }}</template>
      </Column>
      <Column header="Téléphone">
        <template #body="{ data }">{{ data.phones?.[0]?.number }}</template>
      </Column>
      <Column header="E-mail">
        <template #body="{ data }">{{ data.emails?.[0]?.address }}</template>
      </Column>
      <Column header="Contacts" style="width: 6rem">
        <template #body="{ data }">{{ data.contacts_count ?? 0 }}</template>
      </Column>
      <Column header="Statut">
        <template #body="{ data }">
          <Tag :value="data.status.label" :severity="statusSeverity(data.status.value)" />
        </template>
      </Column>
    </DataTable>

    <ClientFormDialog v-model:visible="dialogOpen" :client="null" @saved="onSaved" @logo-failed="onLogoFailed" />
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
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

.favorite {
  color: var(--p-yellow-500);
  margin-right: 0.25rem;
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}
</style>
