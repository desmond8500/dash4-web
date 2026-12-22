<script setup lang="ts">
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import Button from 'primevue/button'
import AskDialog from '@/components/AskDialog.vue'
import ServerUnreachable from '@/components/ServerUnreachable.vue'
import { useAuthStore } from '@/stores/auth'
import { newVersion } from '@/utils/newVersion'

const auth = useAuthStore()
const reload = () => location.reload()
</script>

<template>
  <Toast position="top-right" />
  <ConfirmDialog />
  <AskDialog />
  <div v-if="newVersion" class="new-version" role="status">
    <span>Une nouvelle version de Dash4 est en ligne.</span>
    <Button label="Recharger" size="small" severity="secondary" @click="reload" />
  </div>
  <ServerUnreachable v-if="auth.unreachable" />
  <RouterView v-else />
</template>

<style scoped>
.new-version {
  position: fixed;
  inset: auto 0 1rem;
  z-index: 1200;
  width: fit-content;
  max-width: calc(100vw - 2rem);
  margin-inline: auto;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem 0.5rem 1rem;
  border-radius: 12px;
  background: var(--tyto-green-deep, #0d3f2a);
  color: #fff;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.25);
}
</style>
