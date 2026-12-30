<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Password from 'primevue/password'
import TytoLogo from '@/components/TytoLogo.vue'
import { apiErrorMessage } from '@/utils/errors'
import { account, portalApi } from './session'

/** Espace client : connexion, ou demande d'un lien « mot de passe oublié ». */
const router = useRouter()
const route = useRoute()
const forgot = ref(false)
const form = reactive({ email: '', password: '' })
const loading = ref(false)
const error = ref<string | null>(null)
const sent = ref<string | null>(null)

async function submit(): Promise<void> {
  error.value = null
  sent.value = null
  loading.value = true
  try {
    if (forgot.value) {
      sent.value = await portalApi.portal.forgotPassword(form.email.trim())
      return
    }
    account.value = await portalApi.portal.login(form.email.trim(), form.password)
    const target = String(route.query.redirect ?? '')
    // Seulement une page de l'espace client
    await router.push(/^\/client(\/|$)/.test(target) ? target : { name: 'portal-home' })
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

function toggle(): void {
  forgot.value = !forgot.value
  error.value = null
  sent.value = null
}
</script>

<template>
  <main class="auth">
    <form class="card" @submit.prevent="submit">
      <TytoLogo on="light" />
      <h1>{{ forgot ? 'Mot de passe oublié' : 'Espace client' }}</h1>
      <p class="muted">{{ forgot ? 'Recevez un lien pour choisir un nouveau mot de passe.' : "Vos devis et l'avancement de vos projets." }}</p>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Message v-if="sent" severity="success" :closable="false">{{ sent }}</Message>
      <div class="form-field">
        <label for="p-email">Adresse e-mail</label>
        <InputText id="p-email" v-model="form.email" type="email" autocomplete="username" required />
      </div>
      <div v-if="!forgot" class="form-field">
        <label for="p-password">Mot de passe</label>
        <Password v-model="form.password" input-id="p-password" :feedback="false" toggle-mask fluid required autocomplete="current-password" />
      </div>
      <Button type="submit" :label="forgot ? 'Recevoir le lien' : 'Se connecter'" :loading="loading" fluid />
      <Button type="button" :label="forgot ? 'Retour à la connexion' : 'Mot de passe oublié ?'" text size="small" @click="toggle" />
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
