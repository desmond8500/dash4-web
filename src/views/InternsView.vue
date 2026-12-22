<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import PageHero from '@/components/PageHero.vue'
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import type { Intern, InternStatus } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import { internSeverity } from '@/utils/interns'
import InternFormDialog from '@/components/interns/InternFormDialog.vue'

/** Stagiaires : liste par année et par état (à venir, en cours, terminé), ajout d'un stagiaire. */
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()

const interns = ref<Intern[]>([])
const years = ref<number[]>([])
const year = ref<number | null>(null)
const status = ref<InternStatus | null>(null)
const search = ref('')
const loading = ref(false)
const formOpen = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    const r = await api.interns.list({ year: year.value ?? undefined, status: status.value ?? undefined, search: search.value || undefined })
    interns.value = r.data
    years.value = r.meta.years
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 300)
})
watch([year, status], load)
onMounted(load)

function open(intern: Intern): void {
  void router.push({ name: 'intern', params: { id: intern.id } })
}
</script>

<template>
  <div class="page">
    <PageHero title="Stagiaires" subtitle="Suivi des stagiaires : périodes, encadrants, documents." icon="pi pi-graduation-cap">
      <template #actions>
        <Button v-if="auth.can('interns.create')" label="Nouveau stagiaire" icon="pi pi-plus" @click="formOpen = true" />
      </template>
    </PageHero>

    <div class="filters">
      <InputText v-model="search" placeholder="Rechercher un nom" />
      <Select v-model="year" :options="years" placeholder="Toutes les années" show-clear />
      <SelectButton
        v-model="status"
        :options="[{ value: 'current', label: 'En cours' }, { value: 'upcoming', label: 'À venir' }, { value: 'done', label: 'Terminés' }]"
        option-label="label"
        option-value="value"
      />
    </div>

    <DataTable :value="interns" :loading="loading" data-key="id" size="small" row-hover class="clickable" @row-click="(e) => open(e.data)">
      <Column header="Stagiaire"><template #body="{ data }"><strong><RowLink @open="open(data)">{{ data.full_name }}</RowLink></strong></template></Column>
      <Column field="year" header="Année" style="width: 6rem" />
      <Column header="Période"><template #body="{ data }">du {{ formatDate(data.start_date) }} au {{ formatDate(data.end_date) }}</template></Column>
      <Column field="duration" header="Durée" />
      <Column header="Activités" style="width: 7rem"><template #body="{ data }">{{ data.activities_count ?? 0 }}</template></Column>
      <Column header="État" style="width: 7rem"><template #body="{ data }"><Tag :value="data.status.label" :severity="internSeverity(data.status.value)" /></template></Column>
      <template #empty><p class="muted">Aucun stagiaire{{ year || status || search ? ' pour ces critères' : '' }}.</p></template>
    </DataTable>

    <InternFormDialog v-model:visible="formOpen" :intern="null" @saved="open" />
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}
</style>
