<script setup lang="ts">
import { latest, useListQuery } from '@/composables/useListQuery'
import PageHero from '@/components/PageHero.vue'
import ViewModeToggle from '@/components/ViewModeToggle.vue'
import { useViewMode } from '@/composables/useViewMode'
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { DataTablePageEvent } from 'primevue/datatable'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import { JOURNAL_TYPES } from '@dash4/shared'
import type { Journal, JournalType } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import JournalCreateDialog from '@/components/journals/JournalCreateDialog.vue'
import JournalTable from '@/components/journals/JournalTable.vue'
import { apiErrorMessage } from '@/utils/errors'

const viewMode = useViewMode('journals')
const auth = useAuthStore()
const router = useRouter()
const toast = useToast()
const journals = ref<Journal[]>([])
const total = ref(0)
const loading = ref(false)
const createOpen = ref(false)
const filters = reactive({ search: '', type: null as JournalType | null, mine: false, page: 1 })
useListQuery(filters, () => load())
const last = latest()

async function load(): Promise<void> {
  loading.value = true
  const current = last()
  try {
    const r = await api.journals.list({ search: filters.search || undefined, type: filters.type ?? undefined, mine: filters.mine, page: filters.page, per_page: 50 })
    if (!current()) return
    journals.value = r.data
    total.value = r.meta.total
  } catch (e) {
    if (!current()) return
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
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
  () => [filters.type, filters.mine],
  () => {
    filters.page = 1
    void load()
  },
)
function onPage(e: DataTablePageEvent): void {
  filters.page = e.page + 1
  void load()
}
onMounted(load)
</script>

<template>
  <div class="page">
    <PageHero title="Journaux d'intervention" subtitle="Rapports d'intervention avec photos, position et envoi au client." icon="pi pi-book">
      <template #actions>
        <ViewModeToggle v-model="viewMode" class="view-toggle" />
        <Button v-if="auth.can('journals.create')" label="Nouveau journal" icon="pi pi-plus" @click="createOpen = true" />
      </template>
    </PageHero>
    <div class="filters">
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="filters.search" placeholder="Titre" />
      </IconField>
      <Select v-model="filters.type" :options="[{ value: null, label: 'Tous les types' }, ...JOURNAL_TYPES]" option-label="label" option-value="value" />
      <label class="switch"><ToggleSwitch v-model="filters.mine" /> Les miens</label>
    </div>
    <JournalTable :cards="viewMode === 'cards'" :journals="journals" :loading="loading" lazy :first="(filters.page - 1) * 50" :total="total" @page="onPage" />
    <JournalCreateDialog v-model:visible="createOpen" @created="(j) => router.push({ name: 'journal', params: { id: j.id } })" />
  </div>
</template>

<style scoped>
.filters,
.switch {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  flex-wrap: wrap;
}

.switch {
  gap: 0.5rem;
}
</style>
