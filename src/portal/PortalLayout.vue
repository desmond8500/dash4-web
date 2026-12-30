<script setup lang="ts">
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import TytoLogo from '@/components/TytoLogo.vue'
import { account, portalLogout } from './session'

const router = useRouter()

async function logout(): Promise<void> {
  await portalLogout()
  await router.push({ name: 'portal-login' })
}
</script>

<template>
  <div class="portal">
    <header>
      <div class="bar">
        <RouterLink :to="{ name: 'portal-home' }" aria-label="Accueil de l'espace client"><TytoLogo on="dark" /></RouterLink>
        <span class="who">
          <strong>{{ account?.client.name }}</strong>
          <span>{{ account?.name }}</span>
        </span>
        <Button class="out" label="Déconnexion" icon="pi pi-sign-out" text size="small" @click="logout" />
      </div>
    </header>
    <main><RouterView /></main>
    <footer v-if="account">
      {{ account.company.name }}<template v-if="account.company.phone"> · <a :href="`tel:${account.company.phone}`">{{ account.company.phone }}</a></template>
      <template v-if="account.company.email"> · <a :href="`mailto:${account.company.email}`">{{ account.company.email }}</a></template>
    </footer>
  </div>
</template>

<style scoped>
.portal {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

header {
  background: linear-gradient(160deg, #0d3f2a, #0a3222);
  color: #e8f3ed;
}

.bar {
  display: flex;
  align-items: center;
  gap: 1rem;
  max-width: 1000px;
  margin: 0 auto;
  padding: 0.75rem 1rem;
}

.who {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  text-align: right;
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}

.out.p-button {
  color: #e8f3ed;
}

.out.p-button:not(:disabled):hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

main {
  flex: 1;
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 1.25rem 1rem;
}

footer {
  padding: 1rem;
  text-align: center;
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
}

@media (max-width: 560px) {
  .out :deep(.p-button-label) {
    display: none;
  }
}
</style>
