<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Checkbox from 'primevue/checkbox'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { guessColumn, IMPORT_COLUMNS, looksLikeHeader, parseSpreadsheet, rowsToHolders, type BadgeTemplate, type ImportColumn } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'

/**
 * Importer une liste de personnes : coller les lignes d'un tableur (Excel, Google Sheets) ou un CSV,
 * vérifier les colonnes devinées, puis importer (1 000 lignes au plus). Doublons : laissés de côté ou mis à jour.
 * Avec un modèle choisi, chaque personne importée reçoit aussitôt son badge.
 */
const props = defineProps<{ templateId?: number | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ imported: [] }>()
const toast = useToast()

const text = ref('')
const header = ref(true)
const columns = ref<ImportColumn[]>([])
const client = ref<ClientOption | null>(null)
const duplicates = ref<'skip' | 'update'>('skip')
const templates = ref<BadgeTemplate[]>([])
const template = ref<number | null>(null)
const saving = ref(false)
const result = ref<string | null>(null)

watch(visible, async (open) => {
  if (!open) return
  text.value = ''
  result.value = null
  template.value = props.templateId ?? null
  if (!templates.value.length) templates.value = await api.badges.searchTemplates().catch(() => [])
})

const table = computed(() => parseSpreadsheet(text.value))
watch(table, (rows) => {
  const first = rows[0] ?? []
  header.value = rows.length > 0 && looksLikeHeader(first)
  const width = Math.max(0, ...rows.map((r) => r.length))
  columns.value = Array.from({ length: width }, (_, i) => (header.value ? guessColumn(first[i] ?? '') : (['lastname', 'firstname', 'job_title', 'employee_number'] as ImportColumn[])[i] ?? 'ignore'))
})
const body = computed(() => (header.value ? table.value.slice(1) : table.value))
const parsed = computed(() => rowsToHolders(body.value, columns.value))
const hasName = computed(() => columns.value.includes('lastname'))

async function run(): Promise<void> {
  saving.value = true
  try {
    const r = await api.badgeHolders.import({
      rows: parsed.value.holders,
      client_id: client.value && typeof client.value === 'object' ? client.value.id : null,
      on_duplicate: duplicates.value,
      template_id: template.value,
    })
    const parts = [`${r.created} personne(s) ajoutée(s)`]
    if (r.updated) parts.push(`${r.updated} mise(s) à jour`)
    if (r.skipped.length) parts.push(`${r.skipped.length} doublon(s) laissé(s) de côté (${r.skipped.slice(0, 5).map((s) => s.name).join(', ')}${r.skipped.length > 5 ? '…' : ''})`)
    if (template.value) parts.push(`${r.assigned} badge(s) créé(s)`)
    result.value = `${parts.join(', ')}.`
    toast.add({ severity: 'success', summary: 'Import terminé', detail: result.value, life: 6000 })
    emit('imported')
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Import impossible', detail: apiErrorMessage(e), life: 8000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" header="Importer une liste de personnes" modal :style="{ width: '860px' }" :breakpoints="{ '900px': '96vw' }">
    <div class="import">
      <p class="muted small">
        Copiez les lignes dans Excel ou Google Sheets (avec la ligne des titres de colonnes si vous l'avez) et collez-les ici.
        Un CSV séparé par des points-virgules ou des virgules fonctionne aussi.
      </p>
      <Textarea v-model="text" rows="6" placeholder="Nom	Prénom	Fonction	Matricule&#10;Ndiaye	Awa	Responsable sécurité	M-0042" class="paste" />

      <template v-if="table.length">
        <label class="inline"><Checkbox v-model="header" binary /> La première ligne contient les titres des colonnes</label>
        <div class="preview">
          <table>
            <thead>
              <tr>
                <th v-for="(_, i) in columns" :key="i">
                  <Select v-model="columns[i]" :options="IMPORT_COLUMNS" option-label="label" option-value="value" size="small" />
                </th>
              </tr>
              <tr v-if="header" class="titles"><td v-for="(c, i) in columns" :key="i">{{ table[0]?.[i] }}</td></tr>
            </thead>
            <tbody>
              <tr v-for="(row, r) in body.slice(0, 6)" :key="r">
                <td v-for="(_, i) in columns" :key="i" :class="{ ignored: columns[i] === 'ignore' }">{{ row[i] }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="muted small">{{ parsed.holders.length }} personne(s) à importer<template v-if="body.length > 6"> (6 premières lignes affichées)</template>.</p>
        <Message v-if="!hasName" severity="warn" :closable="false">Choisissez la colonne « Nom » : elle est obligatoire.</Message>
        <Message v-for="e in parsed.errors.slice(0, 5)" :key="e" severity="warn" :closable="false">{{ e }}</Message>

        <div class="form-grid">
          <div class="form-field">
            <label for="imp-client">Société de toutes ces personnes (facultatif)</label>
            <ClientPicker v-model="client" input-id="imp-client" placeholder="Client de Dash4" />
          </div>
          <div class="form-field">
            <label for="imp-template">Créer aussitôt leur badge (facultatif)</label>
            <Select v-model="template" input-id="imp-template" :options="templates" option-label="name" option-value="id" placeholder="Aucun modèle" show-clear filter />
          </div>
          <div class="form-field form-field--full">
            <label>Personnes déjà dans l'annuaire (même matricule, ou même nom dans la même société)</label>
            <SelectButton v-model="duplicates" :options="[{ value: 'skip', label: 'Les laisser de côté' }, { value: 'update', label: 'Mettre à jour leur fiche' }]" option-label="label" option-value="value" :allow-empty="false" />
          </div>
        </div>
      </template>
      <Message v-if="result" severity="success" :closable="false">{{ result }}</Message>
    </div>
    <template #footer>
      <Button :label="result ? 'Fermer' : 'Annuler'" severity="secondary" text @click="visible = false" />
      <Button
        v-if="!result"
        :label="parsed.holders.length ? `Importer ${parsed.holders.length} personne(s)` : 'Importer'"
        icon="pi pi-upload"
        :loading="saving"
        :disabled="!parsed.holders.length || !hasName || parsed.holders.length > 1000"
        @click="run"
      />
    </template>
  </FormDialog>
</template>

<style scoped>
.import {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.paste {
  width: 100%;
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
}

.inline {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.preview {
  overflow-x: auto;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
}

.preview table {
  border-collapse: collapse;
  font-size: 0.85rem;
  min-width: 100%;
}

.preview th,
.preview td {
  padding: 0.375rem 0.5rem;
  border-bottom: 1px solid var(--p-content-border-color);
  text-align: left;
  white-space: nowrap;
}

.preview .titles td {
  color: var(--p-text-muted-color);
  font-style: italic;
}

.preview td.ignored {
  color: var(--p-text-muted-color);
  text-decoration: line-through;
}
</style>
