<script setup lang="ts">
import { computed, ref } from 'vue'
import Avatar from 'primevue/avatar'
import AvatarGroup from 'primevue/avatargroup'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import type { Task, TaskStatus } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { BOARD_COLUMNS, boardColumns } from '@/utils/tasks'
import { formatDate } from '@/utils/projects'

/**
 * Tableau des tâches (Kanban) au style TYTO : une colonne par statut, cartes glissées d'une colonne
 * à l'autre pour changer le statut (si le compte peut faire avancer la tâche). Au clavier, le menu
 * « Déplacer vers » de chaque carte fait la même chose.
 */
const props = defineProps<{ tasks: Task[]; loading?: boolean }>()
const emit = defineEmits<{ changed: [task: Task] }>()

const toast = useToast()
const columns = computed(() => boardColumns(props.tasks))
const dragged = ref<Task | null>(null)
const over = ref<TaskStatus | null>(null)
const busy = ref<number | null>(null)

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

function onDragStart(e: DragEvent, task: Task): void {
  if (!task.can.progress) return
  dragged.value = task
  e.dataTransfer?.setData('text/plain', String(task.id))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onDrop(status: TaskStatus): void {
  over.value = null
  const task = dragged.value
  dragged.value = null
  if (task) void move(task, status)
}

/** Change le statut : la carte bouge tout de suite, et revient à sa place si l'API refuse. */
async function move(task: Task, status: TaskStatus): Promise<void> {
  if (task.status.value === status || !task.can.progress) return
  const before = task.status
  task.status = { value: status, label: BOARD_COLUMNS.find((c) => c.status === status)!.label }
  busy.value = task.id
  try {
    const saved = await api.tasks.update(task.id, { status })
    Object.assign(task, saved)
    emit('changed', saved)
  } catch (e) {
    task.status = before
    toast.add({ severity: 'error', summary: 'Statut non changé', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="board" :aria-busy="props.loading">
    <section
      v-for="col in BOARD_COLUMNS"
      :key="col.status"
      class="column"
      :class="[`column--${col.status}`, { over: over === col.status }]"
      :aria-label="`${col.label} : ${columns[col.status].length} tâche(s)`"
      @dragover.prevent="over = col.status"
      @dragleave="over = over === col.status ? null : over"
      @drop.prevent="onDrop(col.status)"
    >
      <header class="column-head">
        <i :class="col.icon" aria-hidden="true" />
        <h2>{{ col.label }}</h2>
        <span class="count">{{ columns[col.status].length }}</span>
      </header>

      <div v-if="props.loading && !props.tasks.length" class="center"><ProgressSpinner style="width: 2rem; height: 2rem" /></div>
      <p v-else-if="!columns[col.status].length" class="empty">Aucune tâche</p>

      <article
        v-for="t in columns[col.status]"
        :key="t.id"
        class="card"
        :class="{ urgent: t.priority.value === 'high', late: t.is_overdue, draggable: t.can.progress, busy: busy === t.id }"
        :draggable="t.can.progress"
        @dragstart="onDragStart($event, t)"
        @dragend="(dragged = null), (over = null)"
      >
        <RouterLink :to="{ name: 'task', params: { id: t.id } }" class="card-title">{{ t.title }}</RouterLink>
        <p v-if="t.project || t.client" class="card-sub">{{ t.project?.name ?? t.client?.name }}</p>
        <div class="card-foot">
          <span v-if="t.priority.value === 'high'" class="chip chip--urgent"><i class="pi pi-flag-fill" aria-hidden="true" /> Urgente</span>
          <span v-if="t.due_date" class="chip" :class="{ 'chip--late': t.is_overdue }"><i class="pi pi-calendar" aria-hidden="true" /> {{ formatDate(t.due_date) }}</span>
          <span v-if="t.subtasks_count" class="chip"><i class="pi pi-list-check" aria-hidden="true" /> {{ t.subtasks_done }}/{{ t.subtasks_count }}</span>
          <span class="grow" />
          <AvatarGroup v-if="t.assignees?.length">
            <Avatar v-for="a in t.assignees.slice(0, 3)" :key="a.id" :label="initials(a.full_name)" shape="circle" size="normal" class="who" :title="a.full_name" />
          </AvatarGroup>
        </div>
        <label v-if="t.can.progress" class="move">
          <span class="sr-only">Déplacer « {{ t.title }} » vers</span>
          <select :value="t.status.value" @change="move(t, ($event.target as HTMLSelectElement).value as TaskStatus)">
            <option v-for="c in BOARD_COLUMNS" :key="c.status" :value="c.status">{{ c.label }}</option>
          </select>
        </label>
      </article>
    </section>
  </div>
  <p class="hint muted">Glissez une carte dans une autre colonne pour changer son statut (ou utilisez le menu ⋮ de la carte).</p>
</template>

<style scoped>
.board {
  display: grid;
  grid-template-columns: repeat(4, minmax(240px, 1fr));
  gap: 1rem;
  align-items: start;
  overflow-x: auto;
  padding-bottom: 0.5rem;
}

.column {
  --accent: var(--p-surface-500);
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-height: 220px;
  padding: 0.75rem;
  border-radius: 16px;
  background: color-mix(in srgb, var(--accent) 7%, var(--p-content-background));
  border: 1px solid var(--p-content-border-color);
  border-top: 4px solid var(--accent);
  transition: box-shadow 0.15s ease;
}

.column--in_progress {
  --accent: var(--p-sky-600);
}

.column--blocked {
  --accent: var(--p-red-500);
}

.column--done {
  --accent: var(--p-primary-color);
}

.column.over {
  box-shadow: inset 0 0 0 2px var(--accent);
}

.column-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--accent);
}

.column-head h2 {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 800;
  color: var(--p-text-color);
}

.count {
  margin-left: auto;
  min-width: 1.75rem;
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  color: var(--p-text-color);
  font-size: 0.8rem;
  font-weight: 700;
  text-align: center;
}

.empty {
  margin: 0.5rem 0;
  text-align: center;
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.75rem 0.8rem;
  border-radius: 12px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-left: 3px solid transparent;
  box-shadow: 0 1px 2px rgba(13, 40, 28, 0.05);
}

.card.draggable {
  cursor: grab;
}

.card.urgent {
  border-left-color: var(--tyto-gold);
}

.card.late {
  border-left-color: var(--p-red-500);
}

.card.busy {
  opacity: 0.6;
}

.card-title {
  color: var(--p-text-color);
  font-weight: 700;
  text-decoration: none;
  line-height: 1.3;
}

.card-title:hover {
  color: var(--p-primary-color);
  text-decoration: underline;
}

.card-sub {
  margin: 0;
  font-size: 0.82rem;
  color: var(--p-text-muted-color);
}

.card-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.2rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.1rem 0.45rem;
  border-radius: 999px;
  background: var(--p-content-hover-background);
  font-size: 0.75rem;
  font-weight: 600;
}

.chip--late {
  background: color-mix(in srgb, var(--p-red-500) 14%, transparent);
  color: var(--danger-text);
}

:root.app-dark .chip--late {
  color: var(--danger-text);
}

.chip--urgent {
  background: color-mix(in srgb, var(--tyto-gold) 20%, transparent);
  color: var(--tyto-gold-text);
}

.who {
  width: 2rem;
  height: 2rem;
  font-size: 0.75rem;
  border: 2px solid var(--p-content-background);
  font-weight: 700;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

.grow {
  flex: 1;
}

/* Déplacement au clavier : petit menu discret en haut à droite de la carte */
.move {
  position: absolute;
  top: 0.45rem;
  right: 0.45rem;
}

.move select {
  max-width: 1.6rem;
  height: 1.6rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: transparent;
  cursor: pointer;
  appearance: none;
  background-image: linear-gradient(var(--p-text-muted-color), var(--p-text-muted-color));
  background-size: 0;
}

.move::after {
  content: '\22EE';
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--p-text-muted-color);
  pointer-events: none;
}

.move select:focus-visible {
  outline: 2px solid var(--p-primary-color);
}

.move select option {
  color: var(--p-text-color);
  background: var(--p-content-background);
}

.card-title {
  padding-right: 1.5rem;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.center {
  display: flex;
  justify-content: center;
  padding: 1rem;
}

.hint {
  margin: 0.5rem 0 0;
  font-size: 0.85rem;
}

@media (prefers-reduced-motion: reduce) {
  .column {
    transition: none;
  }
}
</style>
