<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import PageHero from '@/components/PageHero.vue'
import { onMounted, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Checkbox from 'primevue/checkbox'
import Tag from 'primevue/tag'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { ApiError, printerAdminUrl, type Printer, type PrinterPayload, type PrintJob } from '@dash4/shared'
import { api } from '@/services/api'
import { usePrintersStore } from '@/stores/printers'
import { apiErrorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/clientRequests'

/**
 * Imprimantes réseau (`printing.manage`) : adresse d'impression par e-mail, reconnaissance des scans
 * (adresse d'expédition ou sous-dossier FTP), page d'essai, et dernières impressions.
 */
const toast = useToast()
const confirm = useConfirm()
const store = usePrintersStore()

const printers = ref<Printer[]>([])
const jobs = ref<PrintJob[]>([])
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    ;[printers.value, jobs.value] = await Promise.all([api.printers.list(), api.printers.jobs()])
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
onMounted(load)

const empty = (): PrinterPayload & { id?: number } => ({
  name: '', location: '', model: '', network_address: '', print_email: '', scan_sender: '', scan_folder: '', is_default: false, is_active: true, notes: '',
})
const dialog = ref(false)
const form = ref(empty())
const errors = ref<Record<string, string[]>>({})
const saving = ref(false)

function edit(p?: Printer): void {
  form.value = p
    ? {
        id: p.id, name: p.name, location: p.location ?? '', model: p.model ?? '', network_address: p.network_address ?? '',
        print_email: p.print_email ?? '', scan_sender: p.scan_sender ?? '', scan_folder: p.scan_folder ?? '',
        is_default: p.is_default, is_active: p.is_active, notes: p.notes ?? '',
      }
    : { ...empty(), is_default: printers.value.length === 0 }
  errors.value = {}
  dialog.value = true
}

const nullIfEmpty = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null)

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const { id, ...rest } = form.value
  const payload: PrinterPayload = {
    ...rest,
    name: rest.name.trim(),
    location: nullIfEmpty(rest.location), model: nullIfEmpty(rest.model), network_address: nullIfEmpty(rest.network_address),
    print_email: nullIfEmpty(rest.print_email), scan_sender: nullIfEmpty(rest.scan_sender), scan_folder: nullIfEmpty(rest.scan_folder),
    notes: nullIfEmpty(rest.notes),
  }
  try {
    if (id) await api.printers.update(id, payload)
    else await api.printers.create(payload)
    dialog.value = false
    await load()
    void store.load(true)
  } catch (e) {
    if (e instanceof ApiError) errors.value = e.errors
    toast.add({ severity: 'error', summary: 'Imprimante non enregistrée', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}

const fieldError = (field: string) => errors.value[field]?.[0]

const testing = ref<number | null>(null)
async function test(p: Printer): Promise<void> {
  testing.value = p.id
  try {
    await api.printers.test(p.id)
    toast.add({ severity: 'success', summary: "Page d'essai envoyée", detail: `Elle doit sortir sur ${p.name} d'ici une minute.`, life: 5000 })
    jobs.value = await api.printers.jobs()
  } catch (e) {
    toast.add({ severity: 'error', summary: "Page d'essai non envoyée", detail: apiErrorMessage(e), life: 6000 })
  } finally {
    testing.value = null
  }
}

function remove(p: Printer): void {
  confirm.require({
    header: "Supprimer l'imprimante",
    message: `Supprimer « ${p.name} » ? Les scans déjà reçus sont gardés.`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.printers.remove(p.id)
        await load()
        void store.load(true)
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}
</script>

<template>
  <div class="page">
    <PageHero title="Imprimantes" subtitle="Les imprimantes du réseau et leurs scans." icon="pi pi-print">
      <template #actions>
        <Button label="Ajouter une imprimante" icon="pi pi-plus" @click="edit()" />
      </template>
    </PageHero>

    <p class="muted small">
      Le serveur de Dash4 ne voit pas le réseau du bureau : l'impression « depuis ce poste » passe par la fenêtre d'impression du navigateur
      (imprimantes installées sur l'ordinateur). Pour imprimer à distance, renseignez l'adresse d'impression par e-mail du fabricant
      (HP ePrint, Epson Connect…). Pour recevoir les scans, réglez l'imprimante en « scan vers e-mail » ou « scan vers FTP » (docs/DEPLOIEMENT.md, § 9).
    </p>

    <div class="printer-grid">
      <div v-for="p in printers" :key="p.id" class="printer-card" :class="{ inactive: !p.is_active }">
        <div class="card-head">
          <h2><i class="pi pi-print" aria-hidden="true" /> {{ p.name }}</h2>
          <Tag v-if="p.is_default" value="Par défaut" severity="info" />
          <Tag v-if="!p.is_active" value="Désactivée" severity="secondary" />
        </div>
        <p v-if="p.location || p.model" class="muted">{{ [p.location, p.model].filter(Boolean).join(' · ') }}</p>
        <dl>
          <dt>Impression par e-mail</dt>
          <dd>{{ p.print_email || '—' }}</dd>
          <dt>Scans reçus de</dt>
          <dd>{{ [p.scan_sender, p.scan_folder ? `dossier « ${p.scan_folder} »` : null].filter(Boolean).join(' · ') || '—' }}</dd>
          <dt>Réseau</dt>
          <dd>
            <a v-if="printerAdminUrl(p)" :href="printerAdminUrl(p)!" target="_blank" rel="noopener">{{ p.network_address }}</a>
            <template v-else>—</template>
          </dd>
        </dl>
        <p v-if="p.notes" class="small">{{ p.notes }}</p>
        <div class="card-actions">
          <Button label="Modifier" icon="pi pi-pencil" size="small" severity="secondary" @click="edit(p)" />
          <Button label="Page d'essai" icon="pi pi-file" size="small" severity="secondary" text :loading="testing === p.id" :disabled="!p.can_print_by_email" @click="test(p)" />
          <Button icon="pi pi-trash" size="small" severity="danger" text aria-label="Supprimer" title="Supprimer" @click="remove(p)" />
        </div>
      </div>
      <p v-if="!printers.length && !loading" class="muted">Aucune imprimante. Ajoutez la multifonction du bureau pour recevoir ses scans.</p>
    </div>

    <h2 class="section-title">Dernières impressions</h2>
    <DataTable :value="jobs" size="small" :loading="loading">
      <Column header="Date"><template #body="{ data }">{{ formatDateTime(data.created_at) }}</template></Column>
      <Column header="Imprimante"><template #body="{ data }">{{ data.printer?.name ?? '—' }}</template></Column>
      <Column field="name" header="Fichier" />
      <Column field="copies" header="Ex." />
      <Column header="Par"><template #body="{ data }">{{ data.creator?.full_name ?? '—' }}</template></Column>
      <Column header="État">
        <template #body="{ data }">
          <Tag :value="data.status.label" :severity="data.status.value === 'sent' ? 'success' : 'danger'" :title="data.error ?? undefined" />
        </template>
      </Column>
      <template #empty><span class="muted">Aucune impression envoyée.</span></template>
    </DataTable>

    <FormDialog v-model:visible="dialog" :header="form.id ? 'Modifier l\'imprimante' : 'Ajouter une imprimante'" modal :style="{ width: '640px' }" :breakpoints="{ '700px': '95vw' }">
      <div class="form-grid">
        <div class="form-field form-field--full">
          <label for="pr-name">Nom</label>
          <InputText id="pr-name" v-model="form.name" placeholder="Copieur de l'accueil" :invalid="!!fieldError('name')" />
          <small v-if="fieldError('name')" class="field-error">{{ fieldError('name') }}</small>
        </div>
        <div class="form-field">
          <label for="pr-location">Emplacement</label>
          <InputText id="pr-location" v-model="form.location" placeholder="Bureau, 1er étage" />
        </div>
        <div class="form-field">
          <label for="pr-model">Modèle</label>
          <InputText id="pr-model" v-model="form.model" placeholder="HP LaserJet MFP M428" />
        </div>
        <div class="form-field">
          <label for="pr-address">Adresse réseau</label>
          <InputText id="pr-address" v-model="form.network_address" placeholder="192.168.1.50" :invalid="!!fieldError('network_address')" />
          <small v-if="fieldError('network_address')" class="field-error">{{ fieldError('network_address') }}</small>
          <small v-else class="muted">Lien vers sa page de réglage (depuis le réseau du bureau).</small>
        </div>
        <div class="form-field">
          <label for="pr-email">Adresse d'impression par e-mail</label>
          <InputText id="pr-email" v-model="form.print_email" type="email" placeholder="xxxx@hpeprint.com" :invalid="!!fieldError('print_email')" />
          <small v-if="fieldError('print_email')" class="field-error">{{ fieldError('print_email') }}</small>
          <small v-else class="muted">Vide : impression depuis le poste seulement.</small>
        </div>
        <div class="form-field">
          <label for="pr-sender">Adresse d'expédition des scans</label>
          <InputText id="pr-sender" v-model="form.scan_sender" type="email" placeholder="copieur@votre-domaine.sn" :invalid="!!fieldError('scan_sender')" />
          <small v-if="fieldError('scan_sender')" class="field-error">{{ fieldError('scan_sender') }}</small>
          <small v-else class="muted">Le « De : » des scans envoyés par e-mail.</small>
        </div>
        <div class="form-field">
          <label for="pr-folder">Sous-dossier FTP des scans</label>
          <InputText id="pr-folder" v-model="form.scan_folder" placeholder="accueil" :invalid="!!fieldError('scan_folder')" />
          <small v-if="fieldError('scan_folder')" class="field-error">{{ fieldError('scan_folder') }}</small>
          <small v-else class="muted">Si plusieurs imprimantes déposent dans le dossier des scans.</small>
        </div>
        <div class="form-field form-field--full">
          <label for="pr-notes">Notes</label>
          <Textarea id="pr-notes" v-model="form.notes" rows="2" auto-resize />
        </div>
        <div class="form-field form-field--full checks">
          <span><Checkbox v-model="form.is_default" input-id="pr-default" binary /> <label for="pr-default">Imprimante par défaut</label></span>
          <span><Checkbox v-model="form.is_active" input-id="pr-active" binary /> <label for="pr-active">Active</label></span>
        </div>
      </div>
      <template #footer>
        <Button label="Annuler" severity="secondary" text @click="dialog = false" />
        <Button label="Enregistrer" icon="pi pi-check" :loading="saving" :disabled="!form.name.trim()" @click="save" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.back {
  color: var(--p-text-muted-color);
  text-decoration: none;
  font-size: 0.9rem;
}

.printer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1rem;
}

.printer-card {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 1rem;
  background: var(--p-content-background);
}

.printer-card.inactive {
  opacity: 0.65;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.card-head h2 {
  margin: 0;
  font-size: 1.1rem;
  flex: 1;
}

dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 0.75rem;
  margin: 0.75rem 0;
  font-size: 0.9rem;
}

dt {
  color: var(--p-text-muted-color);
}

dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.card-actions {
  display: flex;
  gap: 0.25rem;
  flex-wrap: wrap;
}

.section-title {
  margin: 1.5rem 0 0.5rem;
  font-size: 1.15rem;
}

.checks {
  flex-direction: row;
  gap: 1.5rem;
}

.checks span {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}
</style>
