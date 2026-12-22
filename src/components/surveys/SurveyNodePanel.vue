<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import { SURVEY_COLORS, type Article, type SiteSurveyNode } from '@dash4/shared'
import ArticlePicker from '@/components/stock/ArticlePicker.vue'

/**
 * Panneau du nœud choisi : libellé, article du catalogue, quantité et unité (le nœud devient une ligne du devis),
 * notes, couleur de la branche ; ajouter dessous ou à côté, monter, descendre, replier, supprimer.
 */
const props = defineProps<{ node: SiteSurveyNode; childCount: number; collapsed: boolean; online: boolean }>()
const emit = defineEmits<{
  change: [fields: Partial<SiteSurveyNode>]
  addChild: []
  addSibling: []
  shift: [delta: -1 | 1]
  toggle: []
  remove: []
  close: []
}>()

const labelInput = ref<InstanceType<typeof InputText> | null>(null)
const isItem = computed(() => props.node.article_id !== null || props.node.quantity !== null)

/** Met le curseur dans le libellé (nœud tout juste ajouté). */
async function focusLabel(): Promise<void> {
  await nextTick()
  const input = (labelInput.value as unknown as { $el?: HTMLInputElement } | null)?.$el
  input?.focus()
}
defineExpose({ focusLabel })
watch(
  () => props.node.id,
  () => {
    if (!props.node.label) void focusLabel()
  },
)

function pickArticle(a: Article): void {
  emit('change', {
    article_id: a.id,
    article: { id: a.id, designation: a.designation, reference: a.reference, unit: a.unit },
    label: props.node.label || a.designation,
    unit: props.node.unit ?? a.unit ?? null,
    quantity: props.node.quantity ?? 1,
  })
}
</script>

<template>
  <aside class="panel">
    <div class="panel-head">
      <strong>{{ isItem ? 'Ligne du devis' : 'Branche' }}</strong>
      <Button icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Fermer" @click="emit('close')" />
    </div>

    <div class="form-field">
      <label for="sv-label">Libellé</label>
      <InputText
        id="sv-label"
        ref="labelInput"
        :model-value="node.label"
        placeholder="Ex. Vidéosurveillance, RDC, Hall…"
        @update:model-value="(v) => emit('change', { label: v ?? '' })"
        @keydown.enter.prevent="emit('addSibling')"
      />
    </div>

    <div class="form-field">
      <label>Article du catalogue</label>
      <div v-if="node.article" class="article">
        <i class="pi pi-box" aria-hidden="true" />
        <span class="grow">{{ node.article.designation }}<small v-if="node.article.reference" class="muted"> · {{ node.article.reference }}</small></span>
        <Button icon="pi pi-times" text rounded size="small" severity="secondary" title="Retirer l'article" aria-label="Retirer l'article" @click="emit('change', { article_id: null, article: null })" />
      </div>
      <ArticlePicker v-if="online" :placeholder="node.article ? 'Changer d\'article' : 'Chercher un article'" @select="pickArticle" />
      <small v-else class="muted">Hors ligne : notez le besoin, l'article se choisira au retour du réseau.</small>
    </div>

    <div class="row">
      <div class="form-field">
        <label for="sv-qty">Quantité</label>
        <InputNumber
          :model-value="node.quantity"
          input-id="sv-qty"
          :min="0"
          :max-fraction-digits="2"
          show-buttons
          button-layout="horizontal"
          placeholder="—"
          @update:model-value="(v) => emit('change', { quantity: v ?? null })"
        />
      </div>
      <div class="form-field unit">
        <label for="sv-unit">Unité</label>
        <InputText id="sv-unit" :model-value="node.unit ?? ''" placeholder="u, m, j…" @update:model-value="(v) => emit('change', { unit: v || null })" />
      </div>
    </div>
    <small class="muted hint">
      {{ isItem ? 'Ce nœud sera une ligne du devis.' : 'Sans article ni quantité, ce nœud est une branche : il deviendra une section du devis.' }}
    </small>

    <div class="form-field">
      <label for="sv-notes">Notes</label>
      <Textarea id="sv-notes" :model-value="node.notes ?? ''" rows="3" auto-resize placeholder="Contraintes, hauteur, accès, remarques du client…" @update:model-value="(v) => emit('change', { notes: v || null })" />
    </div>

    <div class="form-field">
      <label>Couleur</label>
      <div class="colors">
        <button
          v-for="c in SURVEY_COLORS"
          :key="c"
          type="button"
          class="swatch"
          :class="{ on: node.color === c }"
          :style="{ background: c }"
          :aria-label="`Couleur ${c}`"
          @click="emit('change', { color: c })"
        />
      </div>
    </div>

    <div class="actions">
      <Button label="Sous-branche" icon="pi pi-plus" size="small" @click="emit('addChild')" />
      <Button label="À côté" icon="pi pi-plus-circle" size="small" severity="secondary" @click="emit('addSibling')" />
      <Button icon="pi pi-arrow-up" size="small" severity="secondary" text title="Monter" aria-label="Monter" @click="emit('shift', -1)" />
      <Button icon="pi pi-arrow-down" size="small" severity="secondary" text title="Descendre" aria-label="Descendre" @click="emit('shift', 1)" />
      <Button
        v-if="childCount"
        :icon="collapsed ? 'pi pi-eye' : 'pi pi-eye-slash'"
        size="small"
        severity="secondary"
        text
        :title="collapsed ? 'Déplier' : 'Replier'"
        :aria-label="collapsed ? 'Déplier' : 'Replier'"
        @click="emit('toggle')"
      />
      <Button icon="pi pi-trash" size="small" severity="danger" text title="Supprimer" aria-label="Supprimer" @click="emit('remove')" />
    </div>
  </aside>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.75rem 1rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  overflow-y: auto;
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.form-field label {
  font-size: 0.875rem;
  font-weight: 500;
}

.row {
  display: flex;
  gap: 0.5rem;
}

.row .form-field:first-child {
  flex: 1;
  min-width: 0;
}

.row :deep(.p-inputnumber-input) {
  width: 100%;
  min-width: 0;
  text-align: center;
}

.unit {
  width: 5.5rem;
}

.hint {
  margin-top: -0.375rem;
}

.article {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.375rem;
}

.grow {
  flex: 1;
  min-width: 0;
}

.colors {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.swatch {
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
}

.swatch.on {
  border-color: var(--p-text-color);
  box-shadow: 0 0 0 2px var(--p-content-background) inset;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  align-items: center;
}
</style>
