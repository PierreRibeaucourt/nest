import { App } from '@capacitor/app'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import { useSyncExternalStore } from 'react'
import { isNative } from './native'

/**
 * Mises à jour sans réinstaller l'APK.
 *
 * Chaque publication dépose sur GitHub Pages l'app web (le site pour l'ordinateur), un zip de
 * cette même app et update.json : { build, url, native, apk }. L'app Android lit update.json à
 * l'ouverture et au retour au premier plan ; si le build est plus récent, elle télécharge le zip
 * en silence et le met en place la prochaine fois qu'elle passe en arrière-plan.
 *
 * Seul un changement de la partie native (nouveau plugin, autorisation Android) demande un
 * nouvel APK : update.json porte alors un numéro `native` plus grand que celui de l'app
 * installée, et un bandeau propose de le télécharger.
 */

interface Manifest {
  build: number
  url: string
  native: number
  apk?: string
}

const REMOTE = (import.meta.env.VITE_UPDATE_URL as string | undefined) ?? 'https://pierreribeaucourt.github.io/nest/'
const manifestUrl = () => (isNative ? new URL('update.json', REMOTE).href : './update.json')

let apk: string | null = null
const listeners = new Set<() => void>()

/** Adresse du nouvel APK à installer, ou null. */
export function useNewApk(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => apk,
  )
}

async function fetchManifest(): Promise<Manifest | null> {
  try {
    const res = await fetch(`${manifestUrl()}?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    const m = (await res.json()) as Manifest
    return typeof m.build === 'number' ? m : null
  } catch {
    return null
  }
}

let checking = false
let lastCheck = 0

async function check() {
  if (checking || Date.now() - lastCheck < 10 * 60_000) return
  checking = true
  lastCheck = Date.now()
  try {
    const m = await fetchManifest()
    if (!m) return
    if (!isNative) {
      // Sur ordinateur, le site est déjà à jour au prochain chargement : on recharge quand l'onglet est caché.
      if (m.build > __BUILD__) pendingReload = true
      return
    }
    const installed = Number((await App.getInfo()).build) || 0
    if (m.native > installed) {
      apk = m.apk ? new URL(m.apk, REMOTE).href : null
      listeners.forEach((l) => l())
      return
    }
    if (m.build <= __BUILD__) return
    const version = String(m.build)
    const { bundles } = await CapacitorUpdater.list()
    let bundle = bundles.find((b) => b.version === version && b.status === 'success')
    if (!bundle) bundle = await CapacitorUpdater.download({ url: new URL(m.url, REMOTE).href, version })
    await CapacitorUpdater.next({ id: bundle.id })
  } catch (e) {
    console.warn('Mise à jour', e)
  } finally {
    checking = false
  }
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
  if (isNative) {
    // La nouvelle version a démarré : sans cet appel, l'app revient d'elle-même à la précédente.
    void CapacitorUpdater.notifyAppReady()
      .then(tidy)
      .catch(() => {})
  }
  setTimeout(() => void check(), 4000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check()
    else if (pendingReload && !document.activeElement?.matches('input, textarea')) location.reload()
  })
}
