import { App } from '@capacitor/app'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import { useSyncExternalStore } from 'react'
import { isNative } from './native'

/**
 * Mises à jour sans réinstaller l'APK.
 *
 * Chaque publication dépose sur GitHub Pages l'app web (le site pour l'ordinateur), un zip de
 * cette même app et update.json : { build, url, checksum, native, apk }. L'app Android lit update.json au
 * lancement et à chaque retour au premier plan ; si le build est plus récent, elle télécharge le zip.
 * - Au lancement, si on n'a encore rien touché, la nouvelle version s'installe tout de suite.
 * - Sinon, elle s'installe quand l'app passe en arrière-plan, jamais sous les doigts.
 * - Réglages montre où on en est, avec un bouton pour l'installer sans attendre.
 *
 * Seul un changement de la partie native (nouveau plugin, autorisation Android) demande un
 * nouvel APK : update.json porte alors un numéro `native` plus grand que celui de l'app
 * installée, et un bandeau propose de le télécharger.
 */

interface Manifest {
  build: number
  url: string
  /** SHA-256 du zip, en hexadécimal : le module le vérifie et refuse un zip sans. */
  checksum: string
  native: number
  apk?: string
}

export type UpdateState =
  | { step: 'idle' | 'checking' | 'latest' | 'offline' | 'failed' }
  | { step: 'downloading' }
  | { step: 'ready'; id: string; build: number }

const REMOTE = (import.meta.env.VITE_UPDATE_URL as string | undefined) ?? 'https://pierreribeaucourt.github.io/nest/'
const manifestUrl = () => (isNative ? new URL('update.json', REMOTE).href : './update.json')

let apk: string | null = null
let state: UpdateState = { step: 'idle' }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const setState = (s: UpdateState) => {
  state = s
  emit()
}

/** Adresse du nouvel APK à installer, ou null. */
export function useNewApk(): string | null {
  return useSyncExternalStore(subscribe, () => apk)
}

/** Où en est la mise à jour de l'interface (app Android). */
export function useUpdateState(): UpdateState {
  return useSyncExternalStore(subscribe, () => state)
}

async function fetchManifest(): Promise<Manifest | null> {
  const res = await fetch(`${manifestUrl()}?t=${Date.now()}`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`update.json ${res.status}`)
  const m = (await res.json()) as Manifest
  return typeof m.build === 'number' ? m : null
}

const startedAt = Date.now()
let touched = false
let checking = false
let lastCheck = 0

/** Cherche une nouvelle version. `force` : sans attendre la minute entre deux recherches. */
export async function checkForUpdate(force = false) {
  if (checking || state.step === 'ready' || (!force && Date.now() - lastCheck < 60_000)) return
  checking = true
  lastCheck = Date.now()
  if (force) setState({ step: 'checking' })
  try {
    const m = await fetchManifest()
    if (!m) return setState({ step: 'failed' })
    if (!isNative) {
      // Sur ordinateur, le site est déjà à jour au prochain chargement : on recharge quand l'onglet est caché.
      if (m.build > __BUILD__) pendingReload = true
      return setState({ step: 'latest' })
    }
    const installed = Number((await App.getInfo()).build) || 0
    if (m.native > installed) {
      apk = m.apk ? new URL(m.apk, REMOTE).href : null
      return setState({ step: 'latest' })
    }
    if (m.build <= __BUILD__) return setState({ step: 'latest' })

    const version = String(m.build)
    const { bundles } = await CapacitorUpdater.list()
    // Une version qui a déjà échoué à démarrer n'est pas retentée : on attend la suivante.
    if (bundles.some((b) => b.version === version && b.status === 'error')) return setState({ step: 'latest' })
    let bundle = bundles.find((b) => b.version === version && b.status === 'success')
    if (!bundle) {
      setState({ step: 'downloading' })
      bundle = await CapacitorUpdater.download({ url: new URL(m.url, REMOTE).href, version, checksum: m.checksum })
    }
    await CapacitorUpdater.next({ id: bundle.id })
    setState({ step: 'ready', id: bundle.id, build: m.build })
    // Juste après le lancement, rien n'est commencé : autant passer tout de suite à la nouvelle version.
    if (!touched && Date.now() - startedAt < 12_000) await installNow()
  } catch (e) {
    console.warn('Mise à jour', e)
    setState({ step: navigator.onLine ? 'failed' : 'offline' })
  } finally {
    checking = false
  }
}

/** Installe la version téléchargée : l'app se recharge. */
export async function installNow() {
  if (state.step !== 'ready') return
  await CapacitorUpdater.set({ id: state.id })
}

let pendingReload = false

/** Range les anciennes versions téléchargées, pour ne pas remplir le téléphone. */
async function tidy() {
  const { bundle } = await CapacitorUpdater.current()
  const { bundles } = await CapacitorUpdater.list()
  for (const b of bundles) {
    if (b.id !== bundle.id && b.id !== 'builtin' && Number(b.version) < __BUILD__) {
      await CapacitorUpdater.delete({ id: b.id }).catch(() => {})
    }
  }
}

export function initUpdater() {
  const touch = () => (touched = true)
  window.addEventListener('pointerdown', touch, { capture: true, once: true })
  window.addEventListener('keydown', touch, { capture: true, once: true })

  if (isNative) {
    // La nouvelle version a démarré : sans cet appel, l'app revient d'elle-même à la précédente.
    void CapacitorUpdater.notifyAppReady()
      .then(tidy)
      .catch(() => {})
    // Retour au premier plan : l'évènement natif, plus sûr que la visibilité de la page dans Android.
    void App.addListener('resume', () => void checkForUpdate())
  }
  setTimeout(() => void checkForUpdate(), isNative ? 800 : 4000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForUpdate()
    else if (pendingReload && !document.activeElement?.matches('input, textarea')) location.reload()
  })
}
