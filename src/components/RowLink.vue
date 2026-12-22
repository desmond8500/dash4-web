<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/**
 * Nom d'une fiche dans un tableau cliquable : un vrai lien, atteignable au clavier et qui s'ouvre dans un nouvel
 * onglet (Ctrl + clic, clic du milieu). Sans `to`, un bouton qui émet `open` (fiche dans une fenêtre).
 */
const props = defineProps<{ to?: RouteLocationRaw }>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <RouterLink v-if="props.to" :to="props.to" class="table-link" @click.stop><slot /></RouterLink>
  <button v-else type="button" class="table-link" @click.stop="emit('open')"><slot /></button>
</template>

<style scoped>
.table-link {
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  border-radius: 3px;
}
.table-link:hover {
  text-decoration: underline;
}
.table-link:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
</style>
