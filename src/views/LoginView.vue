<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { ApiError } from '@dash4/shared'
import { useAuthStore } from '@/stores/auth'
import TytoLogo from '@/components/TytoLogo.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = reactive({ email: '', password: '' })
const loading = ref(false)
const error = ref<string | null>(null)

async function submit(): Promise<void> {
  error.value = null
  loading.value = true
  try {
    await auth.login(form)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.push(redirect)
  } catch (e) {
    error.value =
      e instanceof ApiError ? (e.fieldError('email') ?? e.message) : 'Connexion impossible. Réessayez.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login">
    <section class="brand-panel" aria-hidden="true">
      <TytoLogo variant="full" />
      <p class="motto">Proximité · Qualité · Confiance</p>
      <p class="tagline">Votre partenaire de confiance, au quotidien.</p>
    </section>
    <form class="card" @submit.prevent="submit">
      <h1>Connexion à Dash4</h1>
      <p class="muted">L'ERP opérationnel de TYTO Services.</p>

      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

      <div class="form-field">
        <label for="email">Adresse e-mail</label>
        <InputText id="email" v-model="form.email" type="email" autocomplete="username" required autofocus />
      </div>

      <div class="form-field">
        <label for="password">Mot de passe</label>
        <Password
          v-model="form.password"
          input-id="password"
          :feedback="false"
          toggle-mask
          fluid
          autocomplete="current-password"
          required
        />
      </div>

      <Button type="submit" label="Se connecter" icon="pi pi-sign-in" :loading="loading" fluid />
      <RouterLink :to="{ name: 'password-forgot', query: form.email ? { email: form.email } : {} }" class="forgot">Mot de passe oublié ?</RouterLink>

    </form>
  </div>
</template>

<style scoped>
.login {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

/* Panneau de marque : vert foncé de la charte, logo doré */
.brand-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.25rem;
  padding: 2rem;
  background:
    radial-gradient(circle at 20% 15%, rgba(201, 162, 39, 0.16), transparent 45%),
    linear-gradient(160deg, var(--sidebar-bg), var(--sidebar-bg-end));
  color: var(--sidebar-text);
  text-align: center;
}

.brand-panel {
  --tyto-gold-text: var(--tyto-gold);
}

.motto {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}

.tagline {
  margin: 0;
  max-width: 22rem;
  color: var(--sidebar-muted);
}

.card {
  align-self: center;
  justify-self: center;
  width: calc(100% - 2rem);
  max-width: 400px;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 2rem;
  border-radius: 16px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  box-shadow: 0 10px 30px rgba(13, 40, 28, 0.08);
}

h1 {
  margin: 0;
  font-size: 1.5rem;
}

p {
  margin: 0;
}

.forgot {
  text-align: center;
  font-size: 0.9rem;
}

@media (max-width: 800px) {
  .login {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
  }

  .brand-panel {
    padding: 1.5rem 1rem;
  }

  .tagline {
    display: none;
  }

  .card {
    margin: 1.5rem 0;
  }
}
</style>
