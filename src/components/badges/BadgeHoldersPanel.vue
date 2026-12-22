<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import { onMounted, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import SelectButton from 'primevue/selectbutton'
import DataTable, { type DataTablePageEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import type { BadgeHolder, BadgeHolderStatus } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'
import BadgeHolderDialog from './BadgeHolderDialog.vue'
import BadgeImportDialog from './BadgeImportDialog.vue'

/** Annuaire des personnes qui portent un badge : recherche, ajout, import d'une liste, photos en lot. */
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()

const rows = ref<BadgeHolder[]>([])
const total = ref(0)
const page = ref(1)
const perPage = ref(50)
const search = ref('')
const status = ref<BadgeHolderStatus | 'all'>('active')
const client = ref<ClientOption | null>(null)
const loading = ref(false)
const dialog = ref(false)
const editingId = ref<number | null>(null)
const importOpen = ref(false)
const photosInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    const r = await api.badgeHolders.list({
      search: search.value || undefined, status: status.value, page: page.value, per_page: perPage.value,
      client_id: client.value && typeof client.value === 'object' ? client.value.id : undefined,
    })
    rows.value = r.data
    total.value = r.meta.total
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    void load()
  }, 300)
})
watch([status, client], () => {
  page.value = 1
  void load()
})
onMounted(load)

function onPage(event: DataTablePageEvent): void {
  page.value = event.page + 1
  perPage.value = event.rows
  void load()
}

function open(id: number | null): void {
  editingId.value = id
  dialog.value = true
}

function remove(h: BadgeHolder): void {
  confirm.require({
    header: 'Supprimer la personne',
    message: `Supprimer « ${h.full_name} » et ses badges pas encore imprimés ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.badgeHolders.remove(h.id)
        void load()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 6000 })
      }
    },
  })
}

async function onPhotos(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  if (!files.length) return
  uploading.value = true
  try {
    const r = await api.badgeHolders.photos(files.map((f) => ({ file: f, filename: f.name })))
    toast.add({ severity: 'success', summary: `${r.matched.length} photo(s) rattachée(s)`, life: 3000 })
    if (r.unmatched.length) {
      toast.add({ severity: 'warn', summary: `${r.unmatched.length} photo(s) sans personne`, detail: `Nommez les fichiers par matricule ou « Prénom Nom » : ${r.unmatched.slice(0, 5).join(', ')}`, life: 8000 })
    }
    void load()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Photos refusées', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <div class="holders">
    <div class="toolbar">
      <InputText v-model="search" placeholder="Rechercher (nom, matricule, fonction, société)" class="search" />
      <SelectButton v-model="status" :options="[{ value: 'active', label: 'Actives' }, { value: 'left', label: 'Parties' }, { value: 'all', label: 'Toutes' }]" option-label="label" option-value="value" :allow-empty="false" size="small" />
      <ClientPicker v-model="client" placeholder="Toutes les sociétés" class="client" />
      <span class="grow" />
      <template v-if="auth.can('badges.create')">
        <Button label="Importer une liste" icon="pi pi-upload" severity="secondary" size="small" text @click="importOpen = true" />
        <Button v-if="auth.can('badges.update')" label="Photos en lot" icon="pi pi-images" severity="secondary" size="small" text :loading="uploading" title="Fichiers nommés par matricule (M-0042.jpg) ou « Prénom Nom »" @click="photosInput?.click()" />
        <Button label="Nouvelle personne" icon="pi pi-plus" size="small" @click="open(null)" />
      </template>
      <input ref="photosInput" type="file" multiple accept="image/png,image/jpeg,image/webp" hidden @change="onPhotos" />
    </div>

    <DataTable
      :value="rows"
      :loading="loading"
      lazy
      paginator
      :rows="perPage"
      :total-records="total"
      :rows-per-page-options="[25, 50, 100, 200]"
      data-key="id"
      size="small"
      row-hover
      class="clickable"
      @page="onPage"
      @row-click="(e) => open(e.data.id)"
    >
      <Column header="" style="width: 3rem">
        <template #body="{ data }">
          <span class="avatar"><img v-if="data.photo_url" :src="data.photo_url" alt="" /><i v-else class="pi pi-user" aria-hidden="true" /></span>
        </template>
      </Column>
      <Column header="Nom">
        <template #body="{ data }"><strong><RowLink @open="open(data.id)">{{ data.full_name }}</RowLink></strong><br /><small class="muted">{{ data.job_title }}</small></template>
      </Column>
      <Column header="Société"><template #body="{ data }">{{ data.company ?? '—' }}</template></Column>
      <Column field="employee_number" header="Matricule" />
      <Column header="Badges en cours" style="width: 9rem"><template #body="{ data }">{{ data.active_badges_count ?? 0 }}</template></Column>
      <Column header="Statut" style="width: 7rem"><template #body="{ data }"><Tag :value="data.status.label" :severity="data.status.value === 'active' ? 'success' : 'secondary'" /></template></Column>
      <Column style="width: 3rem">
        <template #body="{ data }">
          <Button v-if="auth.can('badges.delete')" icon="pi pi-trash" text rounded size="small" severity="danger" aria-label="Supprimer" @click.stop="remove(data)" />
        </template>
      </Column>
      <template #empty>
        <p class="muted">Aucune personne. Ajoutez-en une, ou importez une liste collée depuis un tableur.</p>
      </template>
    </DataTable>

    <BadgeHolderDialog v-model:visible="dialog" :holder-id="editingId" @saved="load" />
    <BadgeImportDialog v-model:visible="importOpen" @imported="load" />
  </div>
</template>

<style scoped>
.holders {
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

.search {
  width: 20rem;
  max-width: 100%;
}

.client {
  width: 14rem;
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

.clickable :deep(tbody tr) {
  cursor: pointer;
}
</style>
