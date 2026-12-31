import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import 'primeicons/primeicons.css'
import '@fontsource-variable/montserrat'
import '@fontsource-variable/inter'
import './style.css'

import App from './App.vue'
import { router } from './router'
import { primeVueFr } from './locale-fr'
import { applyLightStyle, applyTheme, storedLightStyle, storedTheme } from '@/utils/theme'
import { Dash4Preset } from '@/theme/preset'
import { guardUnload } from '@/utils/unsaved'
import { watchNewVersion } from '@/utils/newVersion'
import { watchResponsiveTables } from '@/utils/responsiveTables'

// Thème mémorisé, avant même la connexion (évite un éclair blanc)
applyTheme(storedTheme())

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(PrimeVue, {
  theme: {
    preset: Dash4Preset,
    options: { darkModeSelector: '.app-dark' },
  },
  locale: primeVueFr,
})
// Style clair (Mineral, Paper ou Tabler) : après l'installation du thème PrimeVue
applyLightStyle(storedLightStyle(), false)
app.use(ToastService)
app.use(ConfirmationService)

// Erreur imprévue dans un écran : dite à l'utilisateur (une fois toutes les 10 s) et gardée dans la console
let lastError = 0
app.config.errorHandler = (error, _instance, info) => {
  console.error(error, info)
  if (Date.now() - lastError < 10_000) return
  lastError = Date.now()
  app.config.globalProperties.$toast.add({ severity: 'error', summary: 'Une erreur est survenue', detail: 'Rechargez la page si l\'écran ne répond plus.', life: 6000 })
}
watchNewVersion(router)
guardUnload()

app.mount('#app')

// Tableaux en cartes sur téléphone : intitulé de colonne sur chaque cellule
watchResponsiveTables()
