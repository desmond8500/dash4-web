<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import { useRouter } from 'vue-router'
import DataTable, { type DataTablePageEvent, type DataTableRowClickEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import CardGrid from '@/components/CardGrid.vue'
import type { Task } from '@dash4/shared'
import { formatDate } from '@/utils/projects'
import { taskStatusSeverity } from '@/utils/tasks'

const props = defineProps<{ tasks: Task[]; loading?: boolean; lazy?: boolean; first?: number; total?: number; rows?: number; hideProject?: boolean; cards?: boolean }>()
const emit = defineEmits<{ page: [event: DataTablePageEvent] }>()
const router = useRouter()
const openTask = (t: Task) => router.push({ name: 'task', params: { id: t.id } })
const open = (e: DataTableRowClickEvent) => openTask(e.data as Task)
const slot = (t: Task) => (t.starts_at ? `${formatDate(t.starts_at.slice(0, 10))} ${t.starts_at.slice(11, 16)}` : '')
</script>

<template>
  <CardGrid
    v-if="props.cards"
    :items="props.tasks"
    :loading="props.loading"
    :lazy="props.lazy"
    :total="props.total"
    :rows="props.rows ?? 50" :first="props.first ?? 0"
    :rows-per-page-options="[50, 100]"
    empty-text="Aucune tâche."
    @open="openTask"
    @page="emit('page', $event)"
  >
    <template #card="{ item }">
      <div class="card-head">
        <div>
          <span class="card-title" :class="{ done: item.status.value === 'done' }">
            <i v-if="item.priority.value === 'high'" class="pi pi-exclamation-circle urgent" title="Urgente" />
            {{ item.title }}
          </span>
          <span class="card-sub">{{ [props.hideProject ? null : item.project?.name, item.client?.name].filter(Boolean).join(' · ') }}</span>
        </div>
      </div>
      <div class="card-meta">
        <span><i class="pi pi-users" aria-hidden="true" /> {{ item.assignees?.length ? item.assignees.map((a) => a.full_name).join(', ') : 'Non affectée' }}</span>
        <span v-if="item.starts_at"><i class="pi pi-calendar" aria-hidden="true" /> {{ slot(item) }}</span>
        <span v-if="item.due_date" :class="{ late: item.is_overdue }"><i class="pi pi-flag" aria-hidden="true" /> Échéance {{ formatDate(item.due_date) }}</span>
        <span v-if="item.subtasks_count"><i class="pi pi-list-check" aria-hidden="true" /> {{ item.subtasks_done }}/{{ item.subtasks_count }} sous-tâches</span>
      </div>
      <div class="card-foot">
        <Tag :value="item.is_overdue ? 'En retard' : item.status.label" :severity="item.is_overdue ? 'danger' : taskStatusSeverity(item.status.value)" />
      </div>
    </template>
  </CardGrid>
  <DataTable
    v-else
    :value="props.tasks"
    :loading="props.loading"
    :lazy="props.lazy"
    :paginator="props.lazy"
    :rows="props.rows ?? 50" :first="props.first ?? 0"
    :total-records="props.total"
    data-key="id"
    row-hover
    class="clickable"
    @row-click="open"
    @page="emit('page', $event)"
  >
    <template #empty>Aucune tâche.</template>
    <Column header="Tâche">
      <template #body="{ data }">
        <strong :class="{ done: data.status.value === 'done' }"><RowLink :to="{ name: 'task', params: { id: data.id } }">{{ data.title }}</RowLink></strong>
        <i v-if="data.priority.value === 'high'" class="pi pi-exclamation-circle urgent" title="Urgente" />
        <div class="muted small">
          {{ [props.hideProject ? null : data.project?.name, data.client?.name, data.subtasks_count ? `${data.subtasks_done}/${data.subtasks_count} sous-tâches` : null].filter(Boolean).join(' · ') }}
        </div>
      </template>
    </Column>
    <Column header="Personnes" style="width: 13rem">
      <template #body="{ data }">
        <span v-if="data.assignees?.length">{{ data.assignees.map((a: { full_name: string }) => a.full_name).join(', ') }}</span>
        <span v-else class="muted">Non affectée</span>
      </template>
    </Column>
    <Column header="Planifiée" style="width: 9rem"><template #body="{ data }">{{ slot(data) }}</template></Column>
    <Column header="Échéance" style="width: 8rem">
      <template #body="{ data }"><span :class="{ late: data.is_overdue }">{{ formatDate(data.due_date) }}</span></template>
    </Column>
    <Column header="Statut" style="width: 8rem">
      <template #body="{ data }"><Tag :value="data.is_overdue ? 'En retard' : data.status.label" :severity="data.is_overdue ? 'danger' : taskStatusSeverity(data.status.value)" /></template>
    </Column>
  </DataTable>
</template>

<style scoped>
.clickable :deep(tbody tr) {
  cursor: pointer;
}

.done {
  text-decoration: line-through;
  color: var(--p-text-muted-color);
}

.urgent {
  margin-left: 0.375rem;
  color: var(--danger-text);
}

.late {
  color: var(--danger-text);
  font-weight: 600;
}

.small {
  font-size: 0.8rem;
}
</style>
