<script setup lang="ts">
import { ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import { question, reply, type Question } from '@/utils/ask'

/** Fenêtre unique des questions posées avec `askConfirm` et `askText`. */
const shown = ref<Question | null>(null)
const text = ref('')
watch(question, (q) => {
  if (!q) return
  shown.value = q
  text.value = q.input?.value ?? ''
})
const accept = () => reply(shown.value?.input ? text.value : true)
</script>

<template>
  <Dialog :visible="!!question" modal :header="shown?.title" :style="{ width: '440px' }" :breakpoints="{ '480px': '95vw' }" @update:visible="(v: boolean) => !v && reply(null)">
    <form id="ask-form" @submit.prevent="accept">
      <p v-if="shown?.message" class="message">{{ shown.message }}</p>
      <div v-if="shown?.input" class="form-field">
        <label for="ask-input">{{ shown.input.label }}</label>
        <InputText id="ask-input" v-model="text" autofocus />
      </div>
    </form>
    <template #footer>
      <Button :label="shown?.rejectLabel" severity="secondary" text :autofocus="!shown?.input" @click="reply(null)" />
      <Button :label="shown?.acceptLabel" :severity="shown?.danger ? 'danger' : undefined" type="submit" form="ask-form" :disabled="!!shown?.input && !text.trim()" />
    </template>
  </Dialog>
</template>

<style scoped>
.message {
  margin: 0 0 0.5rem;
}
</style>
