import { Capacitor } from '@capacitor/core'

/** Vrai dans l'app Android ; faux dans le navigateur (version ordinateur). */
export const isNative = Capacitor.isNativePlatform()
