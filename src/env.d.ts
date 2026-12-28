/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL de l'API sans /v1, ex. https://api.dash4.yonkou.info/api */
  readonly VITE_API_URL: string
  /** Adresse de DashCAD (par défaut : /dashcad/index.html sur le domaine de l'API). */
  readonly VITE_DASHCAD_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}
