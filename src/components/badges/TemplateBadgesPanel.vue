<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, onMounted, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import SelectButton from 'primevue/selectbutton'
import Menu from 'primevue/menu'
import DatePicker from 'primevue/datepicker'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import type { MenuItem } from 'primevue/menuitem'
import { ApiError, BADGE_STATUSES, type Badge, type BadgeListMeta, type BadgePdfFormat, type BadgeStatus, type BadgeTemplate } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { openFile } from '@/utils/files'
import { formatDate, fromApiDate, toApiDate } from '@/utils/projects'
import BadgeAssignDialog from './BadgeAssignDialog.vue'
import BadgeHolderDialog from './BadgeHolderDialog.vue'
import BadgeImportDialog from './BadgeImportDialog.vue'

/**
 * Personnes qui ont le badge de ce modèle : états (à imprimer, imprimé, remis, rendu, expiré, perdu),
 * affectation, impression (cartes CR80, planches A4, liste de remise), changement d'état en lot, remplacement.
 */
const props = defineProps<{ template: BadgeTemplate }>()
const emit = defineEmits<{ changed: [] }>()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()

const badges = ref<Badge[]>([])
const meta = ref<BadgeListMeta | null>(null)
const status = ref<BadgeStatus | 'active' | 'to_collect' | 'all'>('active')
const search = ref('')
const selection = ref<Badge[]>([])
const loading = ref(false)
const busy = ref(false)
const assignOpen = ref(false)
const holderOpen = ref(false)
const importOpen = ref(false)
const holderId = ref<number | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    const r = await api.badges.all({ template_id: props.template.id, status: status.value, search: search.value || undefined, per_page: 500 })
    badges.value = r.data
    meta.value = r.meta
    selection.value = selection.value.filter((s) => r.data.some((b) => b.id === s.id))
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
watch(status, load)
onMounted(load)
function changed(): void {
  void load()
  emit('changed')
}

const count = (s: BadgeStatus | 'to_collect') => meta.value?.counts?.[s] ?? 0
const statusOptions = computed(() => [
  { value: 'active', label: `En cours (${count('to_print') + count('printed') + count('given')})` },
  ...(count('to_collect') ? [{ value: 'to_collect', label: `À récupérer (${count('to_collect')})` }] : []),
  ...BADGE_STATUSES.map((s) => ({ value: s.value, label: `${s.label} (${count(s.value)})` })),
  { value: 'all', label: 'Tous' },
])
const severity = (v: BadgeStatus) => BADGE_STATUSES.find((s) => s.value === v)?.severity ?? 'secondary'
/** Badges visés : ceux cochés, sinon tous les badges « à imprimer » affichés. */
const targets = computed(() => (selection.value.length ? selection.value : badges.value.filter((b) => b.status.value === 'to_print')))

// --- Impression -------------------------------------------------------------------------
const printMenu = ref<InstanceType<typeof Menu> | null>(null)
const printItems = computed<MenuItem[]>(() => [
  { label: 'Cartes CR80 (imprimante à cartes)', icon: 'pi pi-id-card', command: () => void print('card') },
  { label: 'Planches A4 à découper', icon: 'pi pi-th-large', command: () => void print('a4') },
  { separator: true },
  { label: 'Liste de remise à signer', icon: 'pi pi-list', command: () => void print('handover') },
])
async function print(format: BadgePdfFormat): Promise<void> {
  const list = targets.value
  if (!list.length) return
  busy.value = true
  try {
    const names = { card: 'Badges', a4: 'Badges (planches A4)', handover: 'Liste de remise' }
    openFile(await api.badges.file(list.map((b) => b.id), format), `${names[format]} — ${props.template.name}.pdf`)
    const toPrint = list.filter((b) => b.status.value === 'to_print')
    if (format !== 'handover' && toPrint.length && auth.can('badges.update')) {
      confirm.require({
        header: 'Badges imprimés ?',
        message: `Passer ${toPrint.length} badge(s) à « Imprimé » une fois l'impression faite ?`,
        icon: 'pi pi-print',
        acceptProps: { label: 'Oui, imprimés' },
        rejectProps: { label: 'Plus tard', severity: 'secondary', text: true },
        accept: () => void setStatus('printed', toPrint),
      })
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'PDF impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
  }
}

// --- États --------------------------------------------------------------------------------
const statusMenu = ref<InstanceType<typeof Menu> | null>(null)
const statusItems = computed<MenuItem[]>(() => BADGE_STATUSES.map((s) => ({ label: `Passer à « ${s.label} »`, command: () => void setStatus(s.value, selection.value) })))
async function setStatus(value: BadgeStatus, list: Badge[]): Promise<void> {
  if (!list.length) return
  try {
    await api.badges.setStatus(list.map((b) => b.id), value)
    toast.add({ severity: 'success', summary: `${list.length} badge(s) : ${BADGE_STATUSES.find((s) => s.value === value)?.label}`, life: 2500 })
    selection.value = []
    changed()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'État non changé', detail: apiErrorMessage(e), life: 6000 })
  }
}

function replace(b: Badge): void {
  confirm.require({
    header: 'Remplacer le badge',
    message: `Le badge ${b.number ?? ''} de ${b.full_name} passe à « Perdu » s'il est encore en circulation, et un nouveau badge est créé, à imprimer.`,
    acceptProps: { label: 'Remplacer' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        const n = await api.badges.replace(b.id)
        toast.add({ severity: 'success', summary: 'Nouveau badge', detail: n.number ?? undefined, life: 3000 })
        changed()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Remplacement impossible', detail: apiErrorMessage(e), life: 6000 })
      }
    },
  })
}

function remove(b: Badge): void {
  confirm.require({
    header: 'Supprimer le badge',
    message: `Supprimer le badge ${b.number ?? ''} de ${b.full_name} ? La personne reste dans l'annuaire.`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.badges.remove(b.id)
        changed()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 6000 })
      }
    },
  })
}

// --- Numéro et validité d'un badge ---------------------------------------------------
const editOpen = ref(false)
const editing = ref<Badge | null>(null)
const editNumber = ref('')
const editValid = ref<Date | null>(null)
const editError = ref<string | null>(null)
function edit(b: Badge): void {
  editing.value = b
  editNumber.value = b.number ?? ''
  editValid.value = fromApiDate(b.valid_until)
  editError.value = null
  editOpen.value = true
}
async function saveEdit(): Promise<void> {
  if (!editing.value) return
  try {
    await api.badges.update(editing.value.id, { number: editNumber.value.trim() || null, valid_until: toApiDate(editValid.value) })
    editOpen.value = false
    changed()
  } catch (e) {
    editError.value = e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : apiErrorMessage(e)
  }
}

function openHolder(id: number | null): void {
  holderId.value = id
  holderOpen.value = true
}
</script>

<template>
  <div class="tpl-badges">
    <div class="toolbar">
      <SelectButton v-model="status" :options="statusOptions" option-label="label" option-value="value" :allow-empty="false" size="small" class="statuses" />
    </div>
    <div class="toolbar">
      <InputText v-model="search" placeholder="Rechercher (nom, numéro, matricule)" class="search" />
      <span class="grow" />
      <Button
        v-if="selection.length && auth.can('badges.update')"
        :label="`Changer l'état (${selection.length})`"
        icon="pi pi-sync"
        severity="secondary"
        size="small"
        text
        @click="(e: Event) => statusMenu?.toggle(e)"
      />
      <Menu ref="statusMenu" :model="statusItems" popup />
      <Button
        :label="selection.length ? `Imprimer (${selection.length})` : `Imprimer les « à imprimer » (${targets.length})`"
        icon="pi pi-print"
        severity="secondary"
        size="small"
        :loading="busy"
        :disabled="!targets.length"
        @click="(e: Event) => printMenu?.toggle(e)"
      />
      <Menu ref="printMenu" :model="printItems" popup />
      <template v-if="auth.can('badges.create')">
        <Button label="Importer" icon="pi pi-upload" severity="secondary" size="small" text title="Importer une liste et créer leurs badges" @click="importOpen = true" />
        <Button label="Nouvelle personne" icon="pi pi-user-plus" severity="secondary" size="small" text @click="openHolder(null)" />
        <Button label="Affecter des personnes" icon="pi pi-users" size="small" @click="assignOpen = true" />
      </template>
    </div>

    <DataTable v-model:selection="selection" :value="badges" :loading="loading" data-key="id" size="small" row-hover scrollable scroll-height="65vh">
      <Column selection-mode="multiple" style="width: 3rem" />
      <Column header="" style="width: 3rem">
        <template #body="{ data }">
          <span class="avatar"><img v-if="data.photo_url" :src="data.photo_url" alt="" /><i v-else class="pi pi-user" aria-hidden="true" /></span>
        </template>
      </Column>
      <Column header="Nom">
        <template #body="{ data }">
          <a href="#" class="name" @click.prevent="openHolder(data.badge_holder_id)">{{ data.full_name }}</a><br />
          <small class="muted">{{ [data.job_title, data.company].filter(Boolean).join(' · ') }}</small>
        </template>
      </Column>
      <Column field="number" header="N°" style="width: 8rem" />
      <Column header="Validité" style="width: 8rem"><template #body="{ data }">{{ data.valid_until ? formatDate(data.valid_until) : '—' }}</template></Column>
      <Column header="Projet"><template #body="{ data }">{{ data.project?.name ?? '—' }}</template></Column>
      <Column header="État" style="width: 8rem"><template #body="{ data }"><Tag :value="data.status.label" :severity="severity(data.status.value)" /></template></Column>
      <Column style="width: 7.5rem">
        <template #body="{ data }">
          <Button v-if="auth.can('badges.update')" icon="pi pi-pencil" text rounded size="small" severity="secondary" aria-label="Numéro et validité" title="Numéro et validité" @click="edit(data)" />
          <Button v-if="auth.can('badges.create') && data.status.value !== 'to_print'" icon="pi pi-replay" text rounded size="small" severity="secondary" aria-label="Remplacer" title="Remplacer (perdu, abîmé, expiré)" @click="replace(data)" />
          <Button v-if="auth.can('badges.delete')" icon="pi pi-trash" text rounded size="small" severity="danger" aria-label="Supprimer" @click="remove(data)" />
        </template>
      </Column>
      <template #empty>
        <p v-if="status === 'to_collect'" class="muted">Aucun badge à récupérer.</p>
        <p v-else class="muted">Aucun badge {{ status === 'active' ? 'en cours' : '' }}. Affectez ce modèle à des personnes de l'annuaire, ou importez une liste.</p>
      </template>
    </DataTable>

    <BadgeAssignDialog v-model:visible="assignOpen" :template="template" @assigned="changed" />
    <BadgeHolderDialog v-model:visible="holderOpen" :holder-id="holderId" :assign-template-id="holderId ? null : template.id" @saved="changed" />
    <BadgeImportDialog v-model:visible="importOpen" :template-id="template.id" @imported="changed" />

    <FormDialog v-model:visible="editOpen" header="Numéro et validité" modal :style="{ width: '420px' }">
      <div class="form-grid">
        <div class="form-field form-field--full"><label for="bd-num">Numéro du badge</label><InputText id="bd-num" v-model="editNumber" /></div>
        <div class="form-field form-field--full">
          <label for="bd-valid">Valable jusqu'au</label>
          <DatePicker v-model="editValid" input-id="bd-valid" date-format="dd/mm/yy" show-icon show-button-bar placeholder="Sans limite" />
        </div>
        <small v-if="editError" class="field-error form-field--full">{{ editError }}</small>
      </div>
      <template #footer>
        <Button label="Annuler" severity="secondary" text @click="editOpen = false" />
        <Button label="Enregistrer" icon="pi pi-check" @click="saveEdit" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.tpl-badges {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}

.statuses {
  flex-wrap: wrap;
}

.search {
  width: 18rem;
  max-width: 100%;
}

.grow {
  flex: 1;
}

.avatar {
  width: 2rem;
  height: 2.6rem;
  border-radius: 0.25rem;
  overflow: hidden;
  background: var(--p-content-hover-background);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--p-text-muted-color);
}

.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.name {
  font-weight: 600;
  color: inherit;
}
</style>
