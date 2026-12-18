/** Dates locales au format AAAA-MM-JJ, sans fuseau horaire. Comparables comme des chaînes. */

export function toISODate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const today = (): string => toISODate(new Date())

export function addDays(s: string, n: number): string {
  const d = fromISODate(s)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

/** Nombre de jours de a à b (positif si b est après a). */
export function daysBetween(a: string, b: string): number {
  const ms = Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))
  return Math.round(ms / 86_400_000)
}

function ymd(s: string): [number, number, number] {
  const [y, m, d] = s.split('-').map(Number)
  return [y, m - 1, d]
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate()
}

/** Même jour, n mois plus tard ; le 31 devient le dernier jour d'un mois plus court. */
export function addMonths(s: string, n: number, wantedDay?: number): string {
  const [y, m, d] = ymd(s)
  const total = y * 12 + m + n
  const ty = Math.floor(total / 12)
  const tm = total - ty * 12
  const day = Math.min(wantedDay ?? d, daysInMonth(ty, tm))
  return toISODate(new Date(ty, tm, day))
}

/** 1 = lundi … 7 = dimanche. */
export function weekday(s: string): number {
  return ((fromISODate(s).getDay() + 6) % 7) + 1
}

/** Lundi de la semaine qui contient cette date. */
export function weekStartOf(s: string): string {
  return addDays(s, 1 - weekday(s))
}

/** Le n-ième jour de la semaine `wd` d'un mois (n = 5 : le dernier). */
export function nthWeekdayOfMonth(year: number, month0: number, wd: number, n: number): string {
  if (n >= 5) {
    const last = toISODate(new Date(year, month0, daysInMonth(year, month0)))
    return addDays(last, -((weekday(last) - wd + 7) % 7))
  }
  const first = toISODate(new Date(year, month0, 1))
  const offset = (wd - weekday(first) + 7) % 7
  return addDays(first, offset + (n - 1) * 7)
}

export const monthOf = (s: string): string => s.slice(0, 7)

export function maxDate(a: string, b: string): string {
  return a > b ? a : b
}

export function minDate(a: string, b: string): string {
  return a < b ? a : b
}

/** Date et heure locales réunies. */
export function at(date: string, time = '00:00'): Date {
  const d = fromISODate(date)
  const [h, m] = time.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d
}

// --- Écriture en français ---------------------------------------------------------

const DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' })
const DAY_SHORT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'long' })
const MONTH_SHORT = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

export const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

export const capitalize = (s: string): string => (s ? s[0].toLocaleUpperCase('fr') + s.slice(1) : s)

export const dayName = (s: string): string => DAY.format(fromISODate(s))
export const dayShort = (s: string): string => DAY_SHORT.format(fromISODate(s)).replace('.', '')
export const monthName = (s: string): string => MONTH.format(fromISODate(s))
export const monthShort = (s: string): string => MONTH_SHORT.format(fromISODate(s)).replace('.', '')
export const dayNumber = (s: string): number => fromISODate(s).getDate()

/** « Vendredi 18 décembre » (l'année seulement si ce n'est pas l'année en cours). */
export function longDate(s: string, ref = today()): string {
  const y = s.slice(0, 4)
  return `${capitalize(dayName(s))} ${dayNumber(s)} ${monthName(s)}${y !== ref.slice(0, 4) ? ` ${y}` : ''}`
}

/** « ven. 18 » ou « 18 janv. » si c'est loin. */
export function shortDate(s: string, ref = today()): string {
  const gap = Math.abs(daysBetween(ref, s))
  if (gap < 7) return `${dayShort(s)}. ${dayNumber(s)}`
  return `${dayNumber(s)} ${monthShort(s)}.`.replace('..', '.')
}

/** « Aujourd'hui », « Demain », « Hier », sinon la date longue. */
export function relativeDate(s: string, ref = today()): string {
  const gap = daysBetween(ref, s)
  if (gap === 0) return "Aujourd'hui"
  if (gap === 1) return 'Demain'
  if (gap === -1) return 'Hier'
  return longDate(s, ref)
}

/** « 18:00 », « 9:15 ». */
export function formatTime(t: string): string {
  const [h, m] = t.split(':')
  return `${Number(h)}:${m}`
}

/** Le moment qui vient dans `min` minutes, arrondi aux 5 minutes du dessus. */
export function inMinutes(min: number, now = new Date()): { date: string; time: string } {
  const d = new Date(now.getTime() + min * 60_000)
  d.setSeconds(0, 0)
  const m = d.getMinutes()
  if (m % 5) d.setMinutes(m + 5 - (m % 5))
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: toISODate(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

// --- Dates rapides ---------------------------------------------------------------

/** Le samedi qui vient (le jour même si on est déjà le week-end). */
export function thisWeekend(day: string): string {
  const wd = weekday(day)
  return wd >= 6 ? day : addDays(day, 6 - wd)
}

/** Le lundi de la semaine prochaine. */
export function nextMonday(day: string): string {
  return addDays(weekStartOf(day), 7)
}
