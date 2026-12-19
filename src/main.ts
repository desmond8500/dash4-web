import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import 'primeicons/primeicons.css'
import '@fontsource-variable/montserrat'
import './style.css'

import App from './App.vue'
import { router } from './router'
import { primeVueFr } from './locale-fr'
import { applyLightStyle, applyTheme, storedLightStyle, storedTheme } from '@/utils/theme'
import { Dash4Preset } from '@/theme/preset'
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
// Style clair (Mineral ou Paper) : après l'installation du thème PrimeVue
applyLightStyle(storedLightStyle(), false)
app.use(ToastService)
app.use(ConfirmationService)

app.mount('#app')

// Tableaux en cartes sur téléphone : intitulé de colonne sur chaque cellule
watchResponsiveTables()
