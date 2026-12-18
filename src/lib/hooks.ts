import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { isAwake, onAwakeChange, useLiveQuery } from './awake'
import { live } from './db'
import { today } from './dates'
import type { Category, Occurrence, Task } from './types'

/* Le jour courant, partagé : il change à minuit et au retour dans l'app. */
let day = today()
const dayListeners = new Set<() => void>()
function checkDay() {
  const d = today()
  if (d === day) return
  day = d
  dayListeners.forEach((l) => l())
}
setInterval(checkDay, 30_000)
onAwakeChange(() => isAwake() && checkDay())

export function useToday(): string {
  return useSyncExternalStore(
    (l) => {
      dayListeners.add(l)
      return () => dayListeners.delete(l)
    },
    () => day,
  )
}

export interface Data {
  categories: Category[]
  tasks: Task[]
  occs: Occurrence[]
  catById: Map<string, Category>
}

/** Toutes les données (quelques centaines de lignes au plus) : chaque écran en tire ce qu'il veut. */
export function useData(): Data | undefined {
  const raw = useLiveQuery(async () => {
    const [categories, tasks, occs] = await Promise.all([live.categories(), live.tasks(), live.occurrences()])
    return { categories, tasks, occs }
  })
  return useMemo(() => (raw ? { ...raw, catById: new Map(raw.categories.map((c) => [c.id, c])) } : undefined), [raw])
}

/** Réserve de la place en bas de l'écran pour une barre fixe (champ d'ajout, boutons du détail). */
export function useDock(px: number) {
  useEffect(() => {
    document.documentElement.style.setProperty('--dock', `${px}px`)
    return () => document.documentElement.style.setProperty('--dock', '0px')
  }, [px])
}

/** Sur téléphone, masque les onglets quand le clavier est ouvert. */
export function watchKeyboard() {
  const isText = (el: EventTarget | null) =>
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'date', 'time'].includes(el.type))
  document.addEventListener('focusin', (e) => {
    if (isText(e.target) && matchMedia('(max-width: 767px)').matches) document.documentElement.dataset.kb = ''
  })
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!isText(document.activeElement)) delete document.documentElement.dataset.kb
    }, 50)
  })
}

/** Vrai quelques instants après un changement : sert à laisser une ligne cochée en place le temps de l'animation. */
export function useLater<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
