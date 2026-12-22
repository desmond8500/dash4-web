<script setup lang="ts">
import { latest, useListQuery } from '@/composables/useListQuery'
import PageHero from '@/components/PageHero.vue'
import StatTile from '@/components/StatTile.vue'
import ViewModeToggle from '@/components/ViewModeToggle.vue'
import { useViewMode } from '@/composables/useViewMode'
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { DataTablePageEvent } from 'primevue/datatable'
import SelectButton from 'primevue/selectbutton'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import { ApiError } from '@dash4/shared'
import type { Task, TaskFilters, TaskSummary } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import TaskDialog from '@/components/tasks/TaskDialog.vue'
import TaskTable from '@/components/tasks/TaskTable.vue'
import TaskBoard from '@/components/tasks/TaskBoard.vue'

const viewMode = useViewMode('tasks')
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()

type Scope = 'mine' | 'open' | 'overdue' | 'unscheduled' | 'done'
const FILTER: Record<Scope, TaskFilters> = {
  mine: { assigned_to: 'me', open: true },
  open: { open: true },
  overdue: { overdue: true },
  unscheduled: { unscheduled: true, open: true },
  done: { status: 'done,cancelled' },
}
const tasks = ref<Task[]>([])
const summary = ref<TaskSummary | null>(null)
const total = ref(0)
const loading = ref(false)
const createOpen = ref(false)
const filters = reactive({ scope: 'open' as Scope, search: '', page: 1 })
useListQuery(filters, () => load())
const last = latest()

// Vue « Tableau » (Kanban par statut), gardée dans le navigateur
const board = ref(readBoard())
function readBoard(): boolean {
  try {
    return localStorage.getItem('dash4.tasks.board') === '1'
  } catch {
    return false
  }
}
watch(board, (on) => {
  try {
    localStorage.setItem('dash4.tasks.board', on ? '1' : '0')
  } catch {
    // stockage indisponible : le choix ne sera pas gardé
  }
  filters.page = 1
  void load()
})

async function load(): Promise<void> {
  loading.value = true
  const current = last()
  try {
    const search = filters.search || undefined
    if (board.value) {
      // Tableau : jusqu'à 200 tâches du filtre, plus les 20 dernières terminées pour la colonne « Terminées »
      const withDone = filters.scope !== 'done' && filters.scope !== 'overdue'
      const [main, done] = await Promise.all([
        api.tasks.list({ ...FILTER[filters.scope], search, page: 1, per_page: 200 }),
        withDone ? api.tasks.list({ ...FILTER[filters.scope], open: undefined, status: 'done', search, page: 1, per_page: 20 }) : Promise.resolve(null),
      ])
      if (!current()) return
      const seen = new Set(main.data.map((t) => t.id))
      tasks.value = [...main.data, ...(done?.data ?? []).filter((t) => !seen.has(t.id))]
      total.value = main.meta.total
    } else {
      const result = await api.tasks.list({ ...FILTER[filters.scope], search, page: filters.page, per_page: 50 })
      if (!current()) return
      tasks.value = result.data
      total.value = result.meta.total
    }
  } catch (e) {
    if (!current()) return
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: e instanceof ApiError ? e.message : undefined, life: 5000 })
  } finally {
    if (current()) loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => filters.search,
  () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      filters.page = 1
      void load()
    }, 300)
  },
)
watch(
  () => filters.scope,
  () => {
    filters.page = 1
    void load()
  },
)
function onPage(e: DataTablePageEvent): void {
  filters.page = e.page + 1
  void load()
}
onMounted(() => {
  void load()
  api.tasks.summary().then((s) => (summary.value = s)).catch(() => undefined)
})
</script>

<template>
  <div class="page">
    <PageHero title="Tâches" subtitle="Les tâches de l'équipe, leurs échéances et leurs responsables." icon="pi pi-check-square">
      <template #actions>
        <SelectButton
          v-model="board"
          :options="[{ v: false, l: 'Liste', i: 'pi pi-list' }, { v: true, l: 'Tableau', i: 'pi pi-objects-column' }]"
          option-label="l"
          option-value="v"
          :allow-empty="false"
          aria-label="Affichage des tâches"
        >
          <template #option="{ option }"><i :class="option.i" aria-hidden="true" /> {{ option.l }}</template>
        </SelectButton>
        <ViewModeToggle v-if="!board" v-model="viewMode" class="view-toggle" />
        <div class="actions">
          <Button label="Planning" icon="pi pi-calendar" severity="secondary" @click="router.push({ name: 'planning' })" />
          <Button v-if="auth.can('tasks.create')" label="Nouvelle tâche" icon="pi pi-plus" @click="createOpen = true" />
        </div>
      </template>
      <template v-if="summary" #stats>
        <StatTile :value="summary.mine_open" label="Mes tâches ouvertes" :hint="`dont ${summary.mine_today} aujourd'hui`" icon="pi pi-user" clickable :active="filters.scope === 'mine'" @click="filters.scope = 'mine'" />
        <StatTile :value="summary.overdue" label="En retard" icon="pi pi-clock" :tone="summary.overdue ? 'red' : 'green'" clickable :active="filters.scope === 'overdue'" @click="filters.scope = 'overdue'" />
        <StatTile v-if="auth.can('tasks.assign')" :value="summary.unassigned" label="Non affectées" icon="pi pi-user-minus" :tone="summary.unassigned ? 'orange' : 'green'" />
      </template>
    </PageHero>

    <div class="filters">
      <SelectButton
        v-model="filters.scope"
        :options="[{ v: 'open', l: 'Ouvertes' }, { v: 'mine', l: 'Les miennes' }, { v: 'overdue', l: 'En retard' }, { v: 'unscheduled', l: 'Non planifiées' }, { v: 'done', l: 'Terminées' }]"
        option-label="l"
        option-value="v"
        :allow-empty="false"
      />
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="filters.search" placeholder="Titre" />
      </IconField>
    </div>

    <TaskBoard v-if="board" :tasks="tasks" :loading="loading" @changed="api.tasks.summary().then((s) => (summary = s)).catch(() => undefined)" />
    <TaskTable v-else :cards="viewMode === 'cards'" :tasks="tasks" :loading="loading" lazy :first="(filters.page - 1) * 50" :total="total" @page="onPage" />
    <TaskDialog v-model:visible="createOpen" @saved="(t) => router.push({ name: 'task', params: { id: t.id } })" />
  </div>
</template>

<style scoped>
.actions {
  display: flex;
  gap: 0.5rem;
}

.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.75rem;
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.875rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  color: inherit;
  font: inherit;
  text-align: left;
}

button.kpi {
  cursor: pointer;
}

.kpi strong {
  font-size: 1.25rem;
}

.kpi.alert strong {
  color: var(--danger-text);
}

.filters {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  align-items: center;
}
</style>
