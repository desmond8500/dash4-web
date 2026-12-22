<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import TytoLogo from '@/components/TytoLogo.vue'
import { useAuthStore } from '@/stores/auth'

/** Session impossible à vérifier au démarrage (réseau ou serveur) : on réessaie, sans déconnecter. */
const RETRY_MS = 15_000
const auth = useAuthStore()
const router = useRouter()
const trying = ref(false)

async function retry(): Promise<void> {
  if (trying.value) return
  trying.value = true
  try {
    await auth.init()
    // L'adresse demandée au départ est restée dans la barre du navigateur
    if (!auth.unreachable) await router.replace(location.pathname + location.search + location.hash)
  } finally {
    trying.value = false
  }
}

let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(() => void retry(), RETRY_MS)
  window.addEventListener('online', retry)
})
onUnmounted(() => {
  clearInterval(timer)
  window.removeEventListener('online', retry)
})
</script>

<template>
  <main class="unreachable">
    <TytoLogo subtitle="Dash4 · ERP" />
    <h1>Serveur injoignable</h1>
    <p role="status">Vérifiez votre connexion. Vous êtes toujours connecté : Dash4 réessaie tout seul et rouvrira la page demandée.</p>
    <Button label="Réessayer maintenant" icon="pi pi-refresh" :loading="trying" @click="retry" />
  </main>
</template>

<style scoped>
.unreachable {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 1.5rem;
  text-align: center;
}
.unreachable h1 {
  margin: 0;
}
.unreachable p {
  margin: 0;
  max-width: 30rem;
  color: var(--p-text-muted-color);
}
</style>
