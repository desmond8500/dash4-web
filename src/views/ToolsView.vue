<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import PageHero from '@/components/PageHero.vue'
import ViewModeToggle from '@/components/ViewModeToggle.vue'
import CardGrid from '@/components/CardGrid.vue'
import { useViewMode } from '@/composables/useViewMode'
import Checkbox from 'primevue/checkbox'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { ApiError, loanDueText, toolSeverity, locationLabel } from '@dash4/shared'
import type { Tool, ToolLoan, ToolOptions, ToolStatus } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { formatDate } from '@/utils/projects'
import { searchOnly } from '@/utils/listSearch'
import ToolFormDialog from '@/components/tools/ToolFormDialog.vue'
import ToolLendDialog from '@/components/tools/ToolLendDialog.vue'
import ToolReturnDialog from '@/components/tools/ToolReturnDialog.vue'
import ToolLabelsDialog from '@/components/tools/ToolLabelsDialog.vue'

/** Outillage : les outils (liés aux articles du stock), qui les a, et les prêts à rendre ou en retard. */
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const toast = useToast()

type View = 'tools' | 'loans'
type Filter = 'all' | ToolStatus
const view = ref<View>(route.query.vue === 'prets' ? 'loans' : 'tools')
const filter = ref<Filter>('all')
const search = ref('')
const tools = ref<Tool[]>([])
const loans = ref<ToolLoan[]>([])
const options = ref<ToolOptions | null>(null)
const loading = ref(false)
const createOpen = ref(false)
const lendFor = ref<Tool | null>(null)
const returnFor = ref<{ tool: Pick<Tool, 'id' | 'title' | 'condition'>; loan: ToolLoan } | null>(null)
const lendOpen = computed({ get: () => !!lendFor.value, set: (v) => !v && (lendFor.value = null) })
const returnOpen = computed({ get: () => !!returnFor.value, set: (v) => !v && (returnFor.value = null) })
const canLend = computed(() => auth.can('tools.lend'))
const canLabels = computed(() => auth.can('tools.view'))
const selected = ref<Tool[]>([])
const viewMode = useViewMode('tools')
const isSelected = (tool: Tool) => selected.value.some((t) => t.id === tool.id)
function toggleSelected(tool: Tool, on: boolean): void {
  selected.value = on ? [...selected.value.filter((t) => t.id !== tool.id), tool] : selected.value.filter((t) => t.id !== tool.id)
}
const labelsOpen = ref(false)
/** Étiquettes : les outils cochés, sinon ceux de la liste affichée. */
const labelTools = computed(() => (selected.value.length ? selected.value : shownTools.value))

watch(view, (v) => void router.replace({ query: { ...route.query, vue: v === 'loans' ? 'prets' : undefined } }))

async function load(): Promise<void> {
  loading.value = true
  try {
    ;[tools.value, loans.value] = await Promise.all([api.tools.list(), api.tools.loans({ open: true })])
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: e instanceof ApiError ? e.message : undefined, life: 5000 })
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  void load()
  options.value = await api.tools.options().catch(() => null)
})

const counts = computed(() => ({
  available: tools.value.filter((t) => t.status.value === 'available').length,
  lent: tools.value.filter((t) => t.status.value === 'lent' || t.status.value === 'late').length,
  late: tools.value.filter((t) => t.status.value === 'late').length,
  unavailable: tools.value.filter((t) => t.status.value === 'unavailable').length,
}))
const filters = computed(() => [
  { v: 'all', l: `Tous (${tools.value.length})` },
  { v: 'available', l: `Disponibles (${counts.value.available})` },
  { v: 'lent', l: `Prêtés (${counts.value.lent})` },
  ...(counts.value.late ? [{ v: 'late', l: `En retard (${counts.value.late})` }] : []),
  ...(counts.value.unavailable ? [{ v: 'unavailable', l: `Indisponibles (${counts.value.unavailable})` }] : []),
])
const shownTools = computed(() =>
  searchOnly(
    tools.value.filter((t) => filter.value === 'all' || t.status.value === filter.value || (filter.value === 'lent' && t.status.value === 'late')),
    search.value,
    (t) => [t.name, t.code, t.serial_number, t.article?.designation, t.article?.reference, t.current_loan?.borrower_label, t.storage_location?.path ?? t.storage_location?.name],
  ),
)
const shownLoans = computed(() =>
  searchOnly(loans.value, search.value, (l) => [l.tool?.title, l.borrower_label, l.project?.name]),
)

function updated(tool: Tool): void {
  tools.value = tools.value.map((t) => (t.id === tool.id ? tool : t))
  void api.tools.loans({ open: true }).then((l) => (loans.value = l))
}
async function remind(toolId: number, loan: ToolLoan): Promise<void> {
  try {
    updated(await api.tools.remind(toolId, loan.id))
    toast.add({ severity: 'success', summary: 'Rappel envoyé', detail: loan.borrower_label, life: 2500 })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Rappel impossible', detail: e instanceof ApiError ? e.message : undefined, life: 6000 })
  }
}
function openReturn(loan: ToolLoan): void {
  const tool = tools.value.find((t) => t.id === loan.tool_id)
  if (tool) returnFor.value = { tool, loan }
}
</script>

<template>
  <div class="page">
    <PageHero title="Outillage" subtitle="Outils, disponibilité, prêts en cours et étiquettes QR." icon="pi pi-wrench">
      <template #actions>
        <ViewModeToggle v-if="view === 'tools'" v-model="viewMode" />
        <Button
          v-if="canLabels && view === 'tools'"
          :label="selected.length ? `Étiquettes QR (${selected.length})` : 'Étiquettes QR'"
          icon="pi pi-qrcode"
          severity="secondary"
          :title="selected.length ? 'Étiquettes des outils cochés' : 'Étiquettes des outils affichés (cochez-en pour choisir)'"
          :disabled="!labelTools.length"
          @click="labelsOpen = true"
        />
        <Button v-if="auth.can('tools.create')" label="Nouvel outil" icon="pi pi-plus" @click="createOpen = true" />
      </template>
    </PageHero>
    <div class="filters">
      <SelectButton
        v-model="view"
        :options="[{ v: 'tools', l: 'Outils' }, { v: 'loans', l: `Prêts en cours (${loans.length})` }]"
        option-label="l"
        option-value="v"
        :allow-empty="false"
        aria-label="Affichage"
      />
      <SelectButton v-if="view === 'tools'" v-model="filter" :options="filters" option-label="l" option-value="v" :allow-empty="false" aria-label="Disponibilité" />
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="search" placeholder="Outil, n°, article, emprunteur…" aria-label="Rechercher un outil" />
      </IconField>
    </div>

    <CardGrid
      v-if="view === 'tools' && viewMode === 'cards'"
      :items="shownTools"
      :loading="loading"
      min-width="16rem"
      :empty-text="search || filter !== 'all' ? 'Aucun outil ne correspond.' : 'Aucun outil enregistré : créez-les à partir des articles du stock.'"
      @open="(t) => router.push({ name: 'tool', params: { id: t.id } })"
    >
      <template #card="{ item }">
        <div class="card-head">
          <span class="thumb">
            <img v-if="item.image_url" :src="item.image_url" alt="" loading="lazy" />
            <i v-else class="pi pi-wrench" aria-hidden="true" />
          </span>
          <div>
            <span class="card-title">{{ item.name }}</span>
            <span class="card-sub">{{ [item.code, item.serial_number ? `S/N ${item.serial_number}` : null].filter(Boolean).join(' · ') }}</span>
          </div>
          <Checkbox
            v-if="canLabels"
            :model-value="isSelected(item)"
            binary
            :aria-label="`Étiquette de ${item.name}`"
            @click.stop
            @update:model-value="(v: boolean) => toggleSelected(item, v)"
          />
        </div>
        <div class="card-meta">
          <span><i class="pi pi-map-marker" aria-hidden="true" /> {{ item.storage_location ? locationLabel(item.storage_location) : 'Emplacement non indiqué' }}</span>
          <span><i class="pi pi-cog" aria-hidden="true" /> {{ item.condition.label }}</span>
          <span v-if="item.current_loan" :class="{ late: item.current_loan.state === 'late' }">
            <i class="pi pi-user" aria-hidden="true" /> {{ item.current_loan.borrower_label }} — {{ loanDueText(item.current_loan) }}
          </span>
        </div>
        <div class="card-foot">
          <Tag :value="item.status.label" :severity="toolSeverity(item.status.value)" />
          <span class="spacer" />
          <template v-if="canLend">
            <Button v-if="item.current_loan" label="Retour" icon="pi pi-sign-in" size="small" text @click.stop="returnFor = { tool: item, loan: item.current_loan }" />
            <Button v-else-if="item.status.value === 'available'" label="Prêter" icon="pi pi-sign-out" size="small" text @click.stop="lendFor = item" />
          </template>
        </div>
      </template>
    </CardGrid>
    <DataTable
      v-else-if="view === 'tools'"
      :value="shownTools"
      :loading="loading"
      v-model:selection="selected"
      data-key="id"
      row-hover
      class="clickable"
      @row-click="(e) => router.push({ name: 'tool', params: { id: e.data.id } })"
    >
      <Column v-if="canLabels" selection-mode="multiple" header-style="width: 3rem" />
      <template #empty>{{ search || filter !== 'all' ? 'Aucun outil ne correspond.' : 'Aucun outil enregistré : créez-les à partir des articles du stock.' }}</template>
      <Column header="" style="width: 4.5rem">
        <template #body="{ data }">
          <span class="thumb">
            <img v-if="data.image_url" :src="data.image_url" alt="" loading="lazy" />
            <i v-else class="pi pi-wrench" aria-hidden="true" />
          </span>
        </template>
      </Column>
      <Column header="Outil">
        <template #body="{ data }">
          <strong><RowLink :to="{ name: 'tool', params: { id: data.id } }">{{ data.name }}</RowLink></strong>
          <div class="muted small">{{ [data.code, data.article?.reference, data.serial_number ? `S/N ${data.serial_number}` : null].filter(Boolean).join(' · ') }}</div>
        </template>
      </Column>
      <Column header="Rangé à" style="width: 10rem"><template #body="{ data }">{{ data.storage_location ? locationLabel(data.storage_location) : '—' }}</template></Column>
      <Column header="État" style="width: 9rem"><template #body="{ data }"><span :class="{ muted: data.condition.value === 'good' }">{{ data.condition.label }}</span></template></Column>
      <Column header="Disponibilité" style="width: 11rem">
        <template #body="{ data }"><Tag :value="data.status.label" :severity="toolSeverity(data.status.value)" /></template>
      </Column>
      <Column header="Chez">
        <template #body="{ data }">
          <template v-if="data.current_loan">
            <strong>{{ data.current_loan.borrower_label }}</strong>
            <div class="small" :class="data.current_loan.state === 'late' ? 'late' : 'muted'">{{ loanDueText(data.current_loan) }}</div>
          </template>
          <span v-else class="muted">—</span>
        </template>
      </Column>
      <Column v-if="canLend" header="" style="width: 9rem">
        <template #body="{ data }">
          <Button v-if="data.current_loan" label="Retour" icon="pi pi-sign-in" size="small" text @click.stop="returnFor = { tool: data, loan: data.current_loan }" />
          <Button v-else-if="data.status.value === 'available'" label="Prêter" icon="pi pi-sign-out" size="small" text @click.stop="lendFor = data" />
        </template>
      </Column>
    </DataTable>

    <DataTable v-else :value="shownLoans" :loading="loading" data-key="id" row-hover class="clickable" @row-click="(e) => router.push({ name: 'tool', params: { id: e.data.tool_id } })">
      <template #empty>Aucun outil prêté en ce moment.</template>
      <Column header="Outil"><template #body="{ data }"><strong><RowLink :to="{ name: 'tool', params: { id: data.tool_id } }">{{ data.tool?.title }}</RowLink></strong></template></Column>
      <Column header="Chez">
        <template #body="{ data }">
          {{ data.borrower_label }}
          <div v-if="data.borrower_phone" class="muted small">{{ data.borrower_phone }}</div>
        </template>
      </Column>
      <Column header="Projet"><template #body="{ data }">{{ data.project?.name ?? '—' }}</template></Column>
      <Column header="Depuis le" style="width: 8rem"><template #body="{ data }">{{ formatDate(data.lent_at) }}</template></Column>
      <Column header="Retour" style="width: 12rem">
        <template #body="{ data }"><Tag :value="loanDueText(data)" :severity="toolSeverity(data.state)" /></template>
      </Column>
      <Column v-if="canLend" header="" style="width: 12rem">
        <template #body="{ data }">
          <Button v-if="data.borrower_id" icon="pi pi-bell" text rounded aria-label="Envoyer un rappel" title="Envoyer un rappel" @click.stop="remind(data.tool_id, data)" />
          <Button label="Retour" icon="pi pi-sign-in" size="small" text @click.stop="openReturn(data)" />
        </template>
      </Column>
    </DataTable>

    <ToolFormDialog v-model:visible="createOpen" :tool="null" :options="options" @saved="(list) => (list.length === 1 ? router.push({ name: 'tool', params: { id: list[0]!.id } }) : load())" />
    <ToolLabelsDialog v-model:visible="labelsOpen" :tools="labelTools" />
    <ToolLendDialog v-model:visible="lendOpen" :tool="lendFor" :options="options" @saved="updated" />
    <ToolReturnDialog v-model:visible="returnOpen" :tool="returnFor?.tool ?? null" :loan="returnFor?.loan ?? null" :options="options" @saved="updated" />
  </div>
</template>

<style scoped>
.spacer {
  flex: 1;
}
.grow {
  flex: 1;
}
.filters {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 0.75rem;
}
.small {
  font-size: 0.85rem;
}
.thumb {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  border: 1px solid var(--p-content-border-color);
  color: var(--p-primary-color);
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.late {
  color: var(--danger-text);
  font-weight: 600;
}
:deep(.clickable tbody tr) {
  cursor: pointer;
}
</style>
