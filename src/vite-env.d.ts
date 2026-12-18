/// <reference types="vite/client" />

/** Version lisible (paquet · commit). */
declare const __APP_VERSION__: string
/** Numéro de cette construction de l'interface (secondes depuis 1970). */
declare const __BUILD__: number
/** Numéro de la partie native attendue (native-version.json). */
declare const __NATIVE__: number

interface ImportMetaEnv {
  /** Adresse du serveur de synchronisation, ex. https://nest.ribeaucourt.fr/api */
  readonly VITE_API_URL?: string
  /** Où l'app Android cherche update.json. */
  readonly VITE_UPDATE_URL?: string
}
