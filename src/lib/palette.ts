import type { ColorKey } from './types'

/** Les couleurs de catégorie : leurs teintes claires et sombres sont dans index.css (--cat-…). */
export const PALETTE: { key: ColorKey; name: string }[] = [
  { key: 'bleu', name: 'Bleu' },
  { key: 'vert', name: "Vert d'eau" },
  { key: 'ocre', name: 'Ocre' },
  { key: 'orange', name: 'Orange' },
  { key: 'lavande', name: 'Lavande' },
  { key: 'rose', name: 'Rose' },
  { key: 'olive', name: 'Olive' },
  { key: 'ardoise', name: 'Ardoise' },
  { key: 'brun', name: 'Brun' },
  { key: 'gris', name: 'Gris' },
]

export const catColor = (key?: ColorKey) => (key ? `var(--cat-${key})` : 'var(--ink-3)')
export const catSoft = (key?: ColorKey) => (key ? `var(--cat-${key}-soft)` : 'var(--sunken)')

/** Pour les confettis : la vraie valeur de chaque couleur, lue dans le thème en cours. */
export function paletteValues(keys: ColorKey[]): string[] {
  const s = getComputedStyle(document.documentElement)
  const list = (keys.length ? keys : PALETTE.map((p) => p.key)).map((k) => s.getPropertyValue(`--cat-${k}`).trim())
  return [...list, s.getPropertyValue('--accent').trim()].filter(Boolean)
}

/** Catégories créées au premier lancement. Identifiants fixes : deux appareils ne les dédoublent pas. */
export const DEFAULT_CATEGORIES: { id: string; name: string; color: ColorKey }[] = [
  { id: 'cat-lessive', name: 'Lessive', color: 'bleu' },
  { id: 'cat-menage', name: 'Ménage', color: 'vert' },
  { id: 'cat-rangement', name: 'Rangement', color: 'ocre' },
  { id: 'cat-valises', name: 'Valises', color: 'orange' },
  { id: 'cat-rendez-vous', name: 'Rendez-vous', color: 'lavande' },
]
