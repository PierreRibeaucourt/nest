import { useSyncExternalStore } from 'react'

/** Réglages propres à cet appareil (pas synchronisés). */
export interface Prefs {
  vibration: boolean
  /** Heure des rappels « le matin même » et « la veille », pour les tâches sans heure. */
  morning: string
  evening: string
  /** Bilan de la semaine : jour (1 = lundi … 7 = dimanche) et heure de la notification. */
  reviewOn: boolean
  reviewDay: number
  reviewTime: string
  /** Dernière catégorie choisie dans le slider. */
  filter?: string
  /** Le guide des rappels (autorisations) a été vu. */
  remindersSetUp?: boolean
}

const KEY = 'nest:prefs'
const DEFAULTS: Prefs = {
  vibration: true,
  morning: '08:00',
  evening: '20:00',
  reviewOn: true,
  reviewDay: 7,
  reviewTime: '19:00',
}

let prefs: Prefs = (() => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
})()

const listeners = new Set<() => void>()

export function getPrefs(): Prefs {
  return prefs
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  prefs = { ...prefs, [key]: value }
  localStorage.setItem(KEY, JSON.stringify(prefs))
  listeners.forEach((l) => l())
}

export function onPrefsChange(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(onPrefsChange, () => prefs)
}
