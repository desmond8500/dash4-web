<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Password from 'primevue/password'
import TytoLogo from '@/components/TytoLogo.vue'
import { apiErrorMessage } from '@/utils/errors'
import { account, portalApi } from './session'

/** Lien reçu par e-mail (invitation ou oubli) : choisir son mot de passe, puis entrer dans l'espace. */
const route = useRoute()
const router = useRouter()
const token = String(route.query.token ?? '')
const form = reactive({ password: '', password_confirmation: '' })
const loading = ref(false)
const error = ref<string | null>(token ? null : 'Ce lien est incomplet. Ouvrez celui reçu par e-mail.')

async function submit(): Promise<void> {
  error.value = null
  loading.value = true
  try {
    account.value = await portalApi.portal.setPassword({ token, ...form })
    await router.replace({ name: 'portal-home' })
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="auth">
    <form class="card" @submit.prevent="submit">
      <TytoLogo on="light" />
      <h1>Choisir mon mot de passe</h1>
      <p class="muted">10 caractères au moins, avec des lettres et des chiffres.</p>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <template v-if="token">
        <div class="form-field">
          <label for="p-new">Mot de passe</label>
          <Password v-model="form.password" input-id="p-new" :feedback="false" toggle-mask fluid required autocomplete="new-password" />
        </div>
        <div class="form-field">
          <label for="p-confirm">Confirmation</label>
          <Password v-model="form.password_confirmation" input-id="p-confirm" :feedback="false" toggle-mask fluid required autocomplete="new-password" />
        </div>
        <Button type="submit" label="Entrer dans mon espace" :loading="loading" fluid />
      </template>
      <RouterLink :to="{ name: 'portal-login' }" class="link">Aller à la connexion</RouterLink>
    </form>
  </main>
</template>

<style scoped>
.auth {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: linear-gradient(160deg, #0d3f2a, #0a3222);
}

.card {
  width: 100%;
  max-width: 400px;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 2rem;
  border-radius: 16px;
  background: var(--p-content-background);
}

h1 {
  margin: 0;
  font-size: 1.5rem;
}

p {
  margin: 0;
}

.link {
  text-align: center;
  font-size: 0.9rem;
}
</style>
