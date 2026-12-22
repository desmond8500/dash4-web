<script setup lang="ts">
import { ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import { confirmLeave, useUnsaved } from '@/utils/unsaved'

/**
 * Fenêtre de saisie : s'utilise comme `Dialog`. Dès qu'un champ a été modifié, la fermer avec la croix ou
 * Échap, ou changer de page, demande une confirmation. Les boutons du bas (Annuler, Enregistrer) ferment sans demander.
 */
defineOptions({ inheritAttrs: false })
const visible = defineModel<boolean>('visible', { required: true })
const dirty = ref(false)
useUnsaved(dirty)
watch(visible, () => (dirty.value = false))

let asking = false

async function onVisible(next: boolean): Promise<void> {
  // Échap est entendu par toutes les fenêtres ouvertes : celle-ci attend la réponse à sa question
  if (asking) return
  if (!next && dirty.value) {
    asking = true
    const leave = await confirmLeave()
    // Laisse finir la touche qui a fermé la question
    setTimeout(() => (asking = false))
    if (!leave) return
  }
  visible.value = next
}
</script>

<template>
  <Dialog v-bind="$attrs" :visible="visible" @update:visible="onVisible">
    <template v-if="$slots.header" #header><slot name="header" /></template>
    <div class="form-dialog-part" @input="dirty = true" @change="dirty = true" @submit.capture="dirty = false"><slot /></div>
    <template v-if="$slots.footer" #footer>
      <div class="form-dialog-part" @click.capture="dirty = false"><slot name="footer" /></div>
    </template>
  </Dialog>
</template>

<style scoped>
/* Le conteneur ne change rien à la mise en page de la fenêtre */
.form-dialog-part {
  display: contents;
}
</style>
