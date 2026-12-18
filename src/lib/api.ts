/**
 * Le serveur de Nest (PHP, chez o2switch) : comptes et synchro.
 * Sans VITE_API_URL, l'app fonctionne sans compte, données sur l'appareil seulement.
 */
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')

export const apiAvailable = !!BASE

// --- Session gardée sur l'appareil ------------------------------------------------

const SESSION_KEY = 'nest:session'

export interface StoredSession {
  token: string
  userId: string
  email: string
}

export function storedSession(): StoredSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')
    return s?.token && s?.userId ? s : null
  } catch {
    return null
  }
}

export function saveSession(s: StoredSession | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  else localStorage.removeItem(SESSION_KEY)
}

// --- Appels ----------------------------------------------------------------------

/** status 0 : pas de réponse (réseau coupé, délai dépassé). code : celui que renvoie le serveur. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(`${code} (${status})`)
  }
}

let onUnauthorized: (() => void) | null = null

/** Session refusée par le serveur (fermée, mot de passe changé) : la session de l'app s'arrête. */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

interface Options {
  method?: 'GET' | 'POST'
  json?: unknown
  /** Sur mobile, une requête peut rester sans réponse plusieurs minutes : on l'abandonne. */
  timeout?: number
}

export async function api<T>(path: string, { method = 'GET', json, timeout = 15_000 }: Options = {}): Promise<T> {
  if (!BASE) throw new ApiError(0, 'local')
  const session = storedSession()
  const headers: Record<string, string> = {}
  if (session) headers.Authorization = `Bearer ${session.token}`
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  let res: Response
  try {
    res = await fetch(`${BASE}/${path}`, {
      method,
      headers,
      body: json !== undefined ? JSON.stringify(json) : undefined,
      signal: AbortSignal.timeout(timeout),
      cache: 'no-store',
    })
  } catch {
    throw new ApiError(0, navigator.onLine ? 'network' : 'offline')
  }
  if (!res.ok) {
    const code = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'http'
    // Seule une session refusée compte : une connexion ratée renvoie 400, pas 401.
    if (res.status === 401 && session && storedSession()?.token === session.token) onUnauthorized?.()
    throw new ApiError(res.status, code)
  }
  return res.json() as Promise<T>
}
