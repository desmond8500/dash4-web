<script setup lang="ts">
import PageHero from '@/components/PageHero.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Button from 'primevue/button'
import SelectButton from 'primevue/selectbutton'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import Checkbox from 'primevue/checkbox'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { baseName, printerAdminUrl, type Scan, type ScanMeta, type ScanStatus } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { usePrintersStore } from '@/stores/printers'
import { apiErrorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/clientRequests'
import { saveFile } from '@/utils/files'
import { attachedRoute, fileSizeLabel } from '@/utils/scans'
import PrintButton from '@/components/printing/PrintButton.vue'
import ScanAttachDialog from '@/components/printing/ScanAttachDialog.vue'

/**
 * Scans à classer : documents envoyés par les imprimantes réseau (scan vers e-mail ou vers FTP, relevés toutes
 * les 5 minutes) ou depuis le poste, à rattacher à un projet, un rapport d'intervention, un devis…
 */
const toast = useToast()
const confirm = useConfirm()
const auth = useAuthStore()
const printers = usePrintersStore()

const status = ref<ScanStatus>('new')
const search = ref('')
const printerFilter = ref<number | null>(null)
const scans = ref<Scan[]>([])
const meta = ref<ScanMeta | null>(null)
const selected = ref<Scan | null>(null)
const checked = ref<number[]>([])
const loading = ref(false)
const fetching = ref(false)
const uploading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = await api.scans.list({ status: status.value, search: search.value || undefined, printer_id: printerFilter.value ?? undefined })
    scans.value = result.data
    meta.value = result.meta
    checked.value = checked.value.filter((id) => scans.value.some((s) => s.id === id))
    if (selected.value) selected.value = scans.value.find((s) => s.id === selected.value!.id) ?? null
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
watch([status, printerFilter], () => {
  selected.value = null
  checked.value = []
  void load()
})
onMounted(() => {
  void load()
  void printers.load()
})

// Aperçu : PDF dans un cadre, image affichée ; TIFF et HEIC : téléchargement
const previewUrl = ref<string | null>(null)
const previewable = computed(() => !!selected.value && ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(selected.value.mime_type ?? ''))
watch(selected, async (scan) => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = null
  if (!scan || !previewable.value) return
  try {
    const blob = await api.scans.file(scan)
    if (selected.value?.id === scan.id) previewUrl.value = URL.createObjectURL(blob)
  } catch {
    // Aperçu facultatif : le fichier reste téléchargeable
  }
})
onBeforeUnmount(() => previewUrl.value && URL.revokeObjectURL(previewUrl.value))

async function fetchNow(): Promise<void> {
  fetching.value = true
  try {
    const r = await api.scans.fetch()
    toast.add({ severity: 'success', summary: r.imported ? `${r.imported} nouveau(x) scan(s)` : 'Aucun nouveau scan', life: 3000 })
    for (const error of r.errors) toast.add({ severity: 'warn', summary: 'Relevé incomplet', detail: error, life: 8000 })
    void load()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Relevé impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    fetching.value = false
  }
}

async function onFiles(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  if (!files.length) return
  uploading.value = true
  try {
    const added = await api.scans.upload(files.map((f) => ({ file: f, filename: f.name })), printerFilter.value)
    toast.add({ severity: 'success', summary: `${added.length} fichier(s) ajouté(s)`, life: 3000 })
    status.value = 'new'
    await load()
    selected.value = scans.value.find((s) => s.id === added[0]?.id) ?? selected.value
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Envoi impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    uploading.value = false
  }
}

const loadFile = () => api.scans.file(selected.value!)
async function download(): Promise<void> {
  try {
    saveFile(await loadFile(), selected.value!.name)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Téléchargement impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}

// Renommer
const renaming = ref(false)
const newName = ref('')
function startRename(): void {
  newName.value = baseName(selected.value!.name)
  renaming.value = true
}
async function saveName(): Promise<void> {
  try {
    const updated = await api.scans.update(selected.value!.id, { name: newName.value.trim() })
    scans.value = scans.value.map((s) => (s.id === updated.id ? updated : s))
    selected.value = updated
    renaming.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Nom non modifié', detail: apiErrorMessage(e), life: 5000 })
  }
}

async function ignore(scan: Scan, restore = false): Promise<void> {
  try {
    await api.scans.ignore(scan.id, restore)
    if (selected.value?.id === scan.id) selected.value = null
    void load()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Action impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}

function remove(scan: Scan): void {
  confirm.require({
    header: 'Supprimer le scan',
    message: `Supprimer « ${scan.name} » ? Le fichier sera effacé.`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.scans.remove(scan.id)
        selected.value = null
        void load()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}

// Classer : le scan affiché, ou ceux cochés
const attachOpen = ref(false)
const attachList = ref<Scan[]>([])
function openAttach(list: Scan[]): void {
  attachList.value = list
  attachOpen.value = true
}
function onAttached(): void {
  checked.value = []
  selected.value = null
  void load()
}
const checkedScans = computed(() => scans.value.filter((s) => checked.value.includes(s.id)))

const statusOptions = computed(() => [
  { value: 'new', label: `À classer${meta.value?.new_count ? ` (${meta.value.new_count})` : ''}` },
  { value: 'attached', label: 'Rattachés' },
  { value: 'ignored', label: 'Ignorés' },
])
const configured = computed(() => !!meta.value && (meta.value.email.configured || meta.value.folder.configured))
const statusSeverity = (s: Scan) => (s.status.value === 'attached' ? 'success' : s.status.value === 'ignored' ? 'secondary' : 'warn')
const canDelete = (s: Scan) => s.status.value !== 'attached' && (auth.can('printing.manage') || s.creator?.id === auth.user?.id || s.status.value === 'ignored')
</script>

<template>
  <div class="page">
    <PageHero title="Scans" subtitle="Documents scannés par les imprimantes, à rattacher." icon="pi pi-images">
      <template #actions>
        <div class="header-actions">
          <Button label="Envoyer des fichiers" icon="pi pi-upload" severity="secondary" :loading="uploading" @click="fileInput?.click()" />
          <Button label="Relever maintenant" icon="pi pi-refresh" severity="secondary" :loading="fetching" :disabled="!configured" @click="fetchNow" />
          <RouterLink v-if="auth.can('printing.manage')" :to="{ name: 'printers' }" class="p-button p-button-text p-button-secondary">
            <i class="pi pi-cog" aria-hidden="true" /> Imprimantes
          </RouterLink>
          <input ref="fileInput" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,.webp,.heic" hidden @change="onFiles" />
        </div>
      </template>
    </PageHero>

    <Message v-if="meta && !configured" severity="info" :closable="false">
      La réception automatique des scans n'est pas encore configurée sur le serveur (docs/DEPLOIEMENT.md, § 9 : « scan vers e-mail » ou
      « scan vers FTP »). En attendant, scannez vers votre ordinateur et utilisez « Envoyer des fichiers ».
    </Message>
    <p v-else-if="meta?.email.configured && meta.email.address" class="muted small">
      Scannez vers <strong>{{ meta.email.address }}</strong><template v-if="meta.folder.configured"> ou vers le dossier FTP de l'imprimante</template> :
      les documents arrivent ici (relevé toutes les 5 minutes).
    </p>
    <p v-else-if="meta?.folder.configured" class="muted small">Scannez vers le dossier FTP de l'imprimante : les documents arrivent ici (relevé toutes les 5 minutes).</p>

    <div class="filters">
      <SelectButton v-model="status" :options="statusOptions" option-label="label" option-value="value" :allow-empty="false" />
      <InputText v-model="search" placeholder="Nom, expéditeur" />
      <Select
        v-if="printers.printers.length > 1"
        v-model="printerFilter"
        :options="printers.printers"
        option-label="name"
        option-value="id"
        placeholder="Toutes les imprimantes"
        show-clear
      />
      <Button
        v-if="checked.length"
        :label="`Classer ${checked.length} scan(s)`"
        icon="pi pi-link"
        @click="openAttach(checkedScans)"
      />
    </div>

    <div class="scanbox">
      <div class="list">
        <div v-for="s in scans" :key="s.id" class="item" :class="{ active: selected?.id === s.id }">
          <Checkbox v-if="s.status.value === 'new'" v-model="checked" :value="s.id" :aria-label="`Choisir ${s.name}`" />
          <button type="button" class="item-body" @click="selected = s">
            <span class="row">
              <strong class="name"><i :class="s.mime_type === 'application/pdf' ? 'pi pi-file-pdf' : 'pi pi-image'" aria-hidden="true" /> {{ s.name }}</strong>
              <small class="muted">{{ formatDateTime(s.received_at) }}</small>
            </span>
            <small class="muted">{{ s.printer?.name ?? s.source.label }} · {{ fileSizeLabel(s.size) }}</small>
            <Tag v-if="s.attached_to" :value="s.attached_to.label" severity="success" class="tag" />
          </button>
        </div>
        <p v-if="!scans.length && !loading" class="muted empty">
          {{ status === 'new' ? 'Aucun scan à classer.' : 'Aucun scan.' }}
        </p>
      </div>

      <div v-if="selected" class="reader">
        <div class="reader-head">
          <div v-if="renaming" class="rename">
            <InputText v-model="newName" autofocus @keyup.enter="saveName" @keyup.escape="renaming = false" />
            <Button icon="pi pi-check" aria-label="Enregistrer" :disabled="!newName.trim()" @click="saveName" />
            <Button icon="pi pi-times" severity="secondary" text aria-label="Annuler" @click="renaming = false" />
          </div>
          <h2 v-else>
            {{ selected.name }}
            <Button v-if="selected.status.value !== 'attached'" icon="pi pi-pencil" text rounded size="small" severity="secondary" aria-label="Renommer" title="Renommer" @click="startRename" />
          </h2>
          <p class="muted">
            <Tag :value="selected.status.label" :severity="statusSeverity(selected)" />
            {{ selected.source.label }}<template v-if="selected.printer"> · {{ selected.printer.name }}</template>
            <template v-if="selected.sender"> · {{ selected.sender }}</template>
            · {{ formatDateTime(selected.received_at) }} · {{ fileSizeLabel(selected.size) }}
          </p>
          <p v-if="selected.attached_to">
            <i class="pi pi-link" aria-hidden="true" /> Rattaché à
            <RouterLink v-if="attachedRoute(selected.attached_to)" :to="attachedRoute(selected.attached_to)!">{{ selected.attached_to.label }}</RouterLink>
            <strong v-else>{{ selected.attached_to.label }}</strong>
            <template v-if="selected.handler"> par {{ selected.handler.full_name }}</template>
          </p>
          <div class="actions">
            <template v-if="selected.status.value === 'new'">
              <Button label="Classer" icon="pi pi-link" @click="openAttach([selected])" />
              <Button label="Ignorer" icon="pi pi-eye-slash" severity="secondary" outlined @click="ignore(selected)" />
            </template>
            <Button v-else-if="selected.status.value === 'ignored'" label="Remettre à classer" icon="pi pi-replay" severity="secondary" @click="ignore(selected, true)" />
            <PrintButton :load="loadFile" :file-name="selected.name" :document-id="selected.document_id ?? undefined" />
            <Button label="Télécharger" icon="pi pi-download" severity="secondary" text @click="download" />
            <Button v-if="canDelete(selected)" icon="pi pi-trash" severity="danger" text aria-label="Supprimer" title="Supprimer" @click="remove(selected)" />
          </div>
        </div>
        <div class="preview">
          <iframe v-if="previewUrl && selected.mime_type === 'application/pdf'" :src="previewUrl" :title="selected.name" />
          <img v-else-if="previewUrl" :src="previewUrl" :alt="selected.name" loading="lazy" />
          <p v-else-if="!previewable" class="muted placeholder">Pas d'aperçu pour ce format : téléchargez le fichier pour l'ouvrir.</p>
          <p v-else class="muted placeholder">Chargement de l'aperçu…</p>
        </div>
      </div>
      <div v-else class="reader muted placeholder">Choisissez un scan pour l'afficher.</div>
    </div>

    <p v-if="printers.printers.length" class="muted small">
      Imprimantes :
      <template v-for="(p, i) in printers.printers" :key="p.id">
        <template v-if="i">, </template>
        <a v-if="printerAdminUrl(p)" :href="printerAdminUrl(p)!" target="_blank" rel="noopener">{{ p.name }}</a>
        <span v-else>{{ p.name }}</span>
      </template>
      (lien vers la page de réglage, depuis le réseau du bureau).
    </p>

    <ScanAttachDialog v-model:visible="attachOpen" :scans="attachList" @attached="onAttached" />
  </div>
</template>

<style scoped>
.header-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  align-items: center;
}

.header-actions a {
  text-decoration: none;
}

.filters {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  align-items: center;
}

.scanbox {
  display: grid;
  grid-template-columns: 360px minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

@media (max-width: 900px) {
  .scanbox {
    grid-template-columns: minmax(0, 1fr);
  }
}

.list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  max-height: 75vh;
  overflow-y: auto;
}

.item {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  border-bottom: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
}

.item.active {
  background: var(--p-content-hover-background);
}

.item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}

.name {
  overflow-wrap: anywhere;
}

.tag {
  align-self: flex-start;
  margin-top: 0.25rem;
}

.empty {
  padding: 1rem;
}

.reader {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 1rem;
  background: var(--p-content-background);
  min-width: 0;
}

.reader-head h2 {
  margin: 0 0 0.25rem;
  overflow-wrap: anywhere;
}

.rename {
  display: flex;
  gap: 0.25rem;
  margin-bottom: 0.25rem;
}

.rename input {
  flex: 1;
}

.actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin: 0.5rem 0;
}

.preview {
  border-top: 1px solid var(--p-content-border-color);
  padding-top: 0.75rem;
}

.preview iframe {
  width: 100%;
  height: 70vh;
  border: 0;
}

.preview img {
  display: block;
  max-width: 100%;
  max-height: 70vh;
  margin: 0 auto;
}

.placeholder {
  text-align: center;
  padding: 3rem 1rem;
}
</style>
