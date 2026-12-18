import { useSyncExternalStore } from 'react'

/** Navigation par l'ancre de l'URL (#/agenda, #/tache/…) : rien à configurer côté serveur. */

export interface Route {
  path: string[]
  query: URLSearchParams
  key: string
}

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '')
  const [p, q = ''] = h.split('?')
  const path = p.split('/').filter(Boolean).map(decodeURIComponent)
  return { path, query: new URLSearchParams(q), key: path.join('/') }
}

let current = parse()
const listeners = new Set<() => void>()

/* Défilement : un nouvel écran s'ouvre en haut, un retour arrière retrouve sa position. */
history.scrollRestoration = 'manual'
const positions = new Map<string, number>()
let shownHash = location.hash
let fresh = false

const emit = () => {
  positions.set(shownHash, window.scrollY)
  shownHash = location.hash
  current = parse()
  listeners.forEach((l) => l())
}
window.addEventListener('hashchange', emit)

/** À appeler après le rendu d'un nouvel écran (useLayoutEffect sur la clé de la route). */
export function applyScroll() {
  const y = fresh ? 0 : (positions.get(location.hash) ?? 0)
  fresh = false
  window.scrollTo(0, y)
  if (y === 0) return
  for (const ms of [40, 120, 300]) setTimeout(() => window.scrollY < y - 2 && window.scrollTo(0, y), ms)
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}

type NavState = { from?: string } | null
const cameFrom = () => (history.state as NavState)?.from

export function navigate(to: string, opts: { replace?: boolean; restore?: boolean } = {}) {
  const url = `#/${to.replace(/^[#/]+/, '')}`
  if (url === location.hash) return
  fresh = !opts.restore
  if (opts.replace) history.replaceState(history.state, '', url)
  else history.pushState({ from: location.hash || '#/' } satisfies NavState, '', url)
  emit()
}

/** Revenir à l'écran précédent de l'app, ou à une page de repli si on est arrivé directement. */
export function goBack(fallback: string) {
  if (cameFrom()) history.back()
  else navigate(fallback, { replace: true, restore: true })
}

export type Tab = 'taches' | 'agenda'

export function tabOf(route: Route): Tab | null {
  const first = route.path[0] ?? 'taches'
  if (first === 'taches' || first === 'categories') return 'taches'
  if (first === 'agenda' || first === 'bilan') return 'agenda'
  return null
}

export function openTab(tab: Tab) {
  navigate(tab)
}
