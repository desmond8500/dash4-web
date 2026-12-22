<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import Textarea from 'primevue/textarea'
import InputNumber from 'primevue/inputnumber'
import DatePicker from 'primevue/datepicker'
import SelectButton from 'primevue/selectbutton'
import RadioButton from 'primevue/radiobutton'
import { useToast } from 'primevue/usetoast'
import { ApiError, type Intern, type InternEvaluationSection } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { fromApiDate, toApiDate } from '@/utils/projects'

/**
 * Fiche d'évaluation du stage (modèle ESP) remplie par l'entreprise : rapport, appréciations, problèmes,
 * note sur 20, date, et la grille (une case par critère, quatre niveaux).
 */
const props = defineProps<{ intern: Intern }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [intern: Intern] }>()
const toast = useToast()

const grid = ref<InternEvaluationSection[]>([])
const hasReport = ref<boolean | null>(null)
const general = ref('')
const strengths = ref('')
const weaknesses = ref('')
const problems = ref('')
const grade = ref<number | null>(null)
const date = ref<Date | null>(null)
const choices = ref<Record<string, number>>({})
const errors = ref<Record<string, string[]>>({})
const saving = ref(false)

const reportOptions = [
  { label: 'Oui', value: true },
  { label: 'Non', value: false },
]

watch(visible, async (open) => {
  if (!open) return
  const e = props.intern.evaluation
  hasReport.value = e?.has_report ?? null
  general.value = e?.general ?? ''
  strengths.value = e?.strengths ?? ''
  weaknesses.value = e?.weaknesses ?? ''
  problems.value = e?.problems ?? ''
  grade.value = e?.grade ?? null
  date.value = fromApiDate(e?.date ?? null) ?? new Date()
  choices.value = { ...(e?.grid ?? {}) }
  errors.value = {}
  if (!grid.value.length) {
    try {
      grid.value = await api.interns.evaluationGrid()
    } catch (err) {
      toast.add({ severity: 'error', summary: "Grille d'évaluation non chargée", detail: apiErrorMessage(err), life: 5000 })
    }
  }
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const saved = await api.interns.update(props.intern.id, {
      evaluation: {
        has_report: hasReport.value,
        general: general.value.trim() || null,
        strengths: strengths.value.trim() || null,
        weaknesses: weaknesses.value.trim() || null,
        problems: problems.value.trim() || null,
        grade: grade.value,
        date: toApiDate(date.value),
        grid: choices.value,
      },
    })
    toast.add({ severity: 'success', summary: 'Évaluation enregistrée', detail: saved.full_name, life: 2500 })
    emit('saved', saved)
    visible.value = false
  } catch (e) {
    if (e instanceof ApiError) errors.value = e.errors
    toast.add({ severity: 'error', summary: 'Évaluation non enregistrée', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}
const fieldError = (k: string) => errors.value[`evaluation.${k}`]?.[0]
</script>

<template>
  <FormDialog v-model:visible="visible" header="Évaluation du stage" modal :style="{ width: '900px' }" :breakpoints="{ '940px': '96vw' }">
    <div class="form-grid">
      <div class="form-field">
        <label>L'entreprise possède-t-elle son rapport ?</label>
        <SelectButton v-model="hasReport" :options="reportOptions" option-label="label" option-value="value" />
      </div>
      <div class="form-field">
        <label for="ev-grade">Note du stage (sur 20)</label>
        <InputNumber v-model="grade" input-id="ev-grade" :min="0" :max="20" :max-fraction-digits="2" :invalid="!!fieldError('grade')" />
        <small v-if="fieldError('grade')" class="field-error">{{ fieldError('grade') }}</small>
      </div>
      <div class="form-field form-field--full">
        <label for="ev-general">Appréciation générale</label>
        <Textarea id="ev-general" v-model="general" rows="2" auto-resize />
      </div>
      <div class="form-field">
        <label for="ev-strengths">Points forts</label>
        <Textarea id="ev-strengths" v-model="strengths" rows="2" auto-resize />
      </div>
      <div class="form-field">
        <label for="ev-weak">Points faibles</label>
        <Textarea id="ev-weak" v-model="weaknesses" rows="2" auto-resize />
      </div>
      <div class="form-field">
        <label for="ev-problems">Problème rencontré pendant le stage</label>
        <Textarea id="ev-problems" v-model="problems" rows="2" auto-resize />
      </div>
      <div class="form-field">
        <label for="ev-date">Date de l'évaluation</label>
        <DatePicker v-model="date" input-id="ev-date" date-format="dd/mm/yy" show-icon />
      </div>
    </div>

    <div v-for="section in grid" :key="section.key" class="grid-section">
      <h3>{{ section.label }}</h3>
      <table class="grid">
        <tbody>
          <tr v-for="c in section.criteria" :key="c.key">
            <th>{{ c.label }}</th>
            <td v-for="(option, i) in c.options" :key="i">
              <label class="choice">
                <RadioButton v-model="choices[`${section.key}-${c.key}`]" :name="`${section.key}-${c.key}`" :value="i" />
                <span>{{ option }}</span>
              </label>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Enregistrer" icon="pi pi-check" :loading="saving" @click="save" />
    </template>
  </FormDialog>
</template>

<style scoped>
.grid-section h3 {
  font-size: 1rem;
  margin: 1rem 0 0.375rem;
}

.grid {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.grid th,
.grid td {
  border: 1px solid var(--p-content-border-color);
  padding: 0.375rem 0.5rem;
  text-align: left;
  vertical-align: middle;
}

.grid th {
  font-weight: 600;
  width: 22%;
}

.choice {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  cursor: pointer;
}
</style>
