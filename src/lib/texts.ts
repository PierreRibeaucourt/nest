import { WEEKDAYS, dayNumber, formatTime, fromISODate, longDate, monthName, weekday } from './dates'
import type { Reminder, Repeat } from './types'

/** La règle de répétition écrite en clair : « Tous les mercredis », « Le premier samedi du mois »… */

const PLURAL = ['lundis', 'mardis', 'mercredis', 'jeudis', 'vendredis', 'samedis', 'dimanches']
const ORDINAL = ['premier', 'deuxième', 'troisième', 'quatrième', 'dernier']

function list(words: string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`
}

function weekdaysText(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b)
  if (sorted.length === 7) return 'tous les jours'
  if (sorted.join() === '1,2,3,4,5') return 'du lundi au vendredi'
  if (sorted.join() === '6,7') return 'le week-end'
  return `les ${list(sorted.map((d) => PLURAL[d - 1]))}`
}

const day1 = (n: number) => (n === 1 ? '1er' : String(n))

/** « le 12 », « le deuxième samedi » (mensuel). */
export function monthlyText(r: Repeat, start: string): string {
  if (r.monthly === 'weekday') {
    const n = Math.min(5, Math.ceil(dayNumber(start) / 7))
    return `le ${ORDINAL[n - 1]} ${WEEKDAYS[weekday(start) - 1]}`
  }
  return `le ${day1(dayNumber(start))}`
}

export function describeRepeat(r: Repeat | undefined, start: string): string {
  if (!r) return 'Une seule fois'
  const n = Math.max(1, r.every)
  let text: string
  if (r.from === 'done') {
    const unit =
      r.unit === 'day'
        ? n === 1 ? 'Tous les jours' : `Tous les ${n} jours`
        : r.unit === 'week'
          ? n === 1 ? 'Toutes les semaines' : `Toutes les ${n} semaines`
          : r.unit === 'month'
            ? n === 1 ? 'Tous les mois' : `Tous les ${n} mois`
            : n === 1 ? 'Tous les ans' : `Tous les ${n} ans`
    text = `${unit} après la dernière fois`
  } else if (r.unit === 'day') {
    text = n === 1 ? 'Tous les jours' : `Tous les ${n} jours`
  } else if (r.unit === 'week') {
    const days = r.weekdays?.length ? r.weekdays : [weekday(start)]
    const w = weekdaysText(days)
    if (n === 1) text = w === 'tous les jours' ? 'Tous les jours' : w === 'du lundi au vendredi' || w === 'le week-end' ? `Chaque semaine, ${w}` : `Tous ${w}`
    else text = `Toutes les ${n} semaines, ${new Set(days).size === 1 ? `le ${WEEKDAYS[days[0] - 1]}` : w}`
  } else if (r.unit === 'month') {
    text = n === 1 ? `Tous les mois, ${monthlyText(r, start)}` : `Tous les ${n} mois, ${monthlyText(r, start)}`
  } else {
    const d = fromISODate(start)
    const when = `le ${day1(d.getDate())} ${monthName(start)}`
    text = n === 1 ? `Tous les ans, ${when}` : `Tous les ${n} ans, ${when}`
  }
  if (r.until) text += `, jusqu'au ${longDate(r.until).replace(/^\S+ /, '')}`
  return text
}

// --- Rappels ---------------------------------------------------------------------

export interface ReminderHours {
  morning: string
  evening: string
}

const hourText = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

/** Le jour d'un rappel, par rapport à celui de la tâche. */
export function reminderDay(day: number): string {
  if (day === 0) return 'Le jour même'
  if (day === -1) return 'La veille'
  if (day === -7) return 'Une semaine avant'
  return `${-day} jours avant`
}

/** L'heure d'un rappel « jour » : la sienne, sinon celle des réglages. */
export const reminderAt = (r: { day: number; at?: string }, hours: ReminderHours) =>
  r.at ?? (r.day === 0 ? hours.morning : hours.evening)

export function describeReminder(r: Reminder, hours: ReminderHours): string {
  if ('day' in r) {
    const t = hourText(reminderAt(r, hours))
    return r.day === 0 && !r.at ? `Le matin même à ${t}` : `${reminderDay(r.day)} à ${t}`
  }
  const m = r.before
  if (m === 0) return "À l'heure"
  if (m < 60) return `${m} min avant`
  if (m === 1440) return 'La veille, même heure'
  if (m % 1440 === 0) return `${m / 1440} jours avant`
  if (m % 60 === 0) return `${m / 60} h avant`
  return `${Math.floor(m / 60)} h ${m % 60} avant`
}

/** Les raccourcis proposés : selon que la tâche a une heure ou non. */
export function reminderChoices(withTime: boolean): Reminder[] {
  return withTime
    ? [{ before: 0 }, { before: 10 }, { before: 30 }, { before: 60 }, { before: 120 }, { before: 1440 }]
    : [{ day: 0 }, { day: -1 }, { day: -2 }]
}

export const sameReminder = (a: Reminder, b: Reminder) =>
  'day' in a ? 'day' in b && a.day === b.day && (a.at ?? '') === (b.at ?? '') : 'before' in b && a.before === b.before

const minutesOf = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Le moment d'un rappel, en minutes depuis minuit le jour de la tâche (négatif : les jours d'avant). */
export function reminderKey(r: Reminder, time: string | undefined, hours: ReminderHours): number {
  return 'day' in r ? r.day * 1440 + minutesOf(reminderAt(r, hours)) : (time ? minutesOf(time) : 0) - r.before
}

/** Les rappels dans l'ordre : du plus proche de la tâche au plus tôt, un seul par moment. */
export function sortReminders(list: Reminder[], time: string | undefined, hours: ReminderHours): Reminder[] {
  const key = (r: Reminder) => reminderKey(r, time, hours)
  const unique = list.filter((r, i) => list.findIndex((x) => key(x) === key(r)) === i)
  return unique.sort((a, b) => key(b) - key(a))
}

/** L'heure d'un rappel « tant de minutes avant » : « 17:30 » pour 30 min avant 18:00. */
export function clockBefore(time: string, before: number): string {
  const t = (((minutesOf(time) - before) % 1440) + 1440) % 1440
  return formatTime(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`)
}

/** Texte de la notification : « Dans 10 min · 18:00 », « Aujourd'hui », « Demain à 10:30 ». */
export function reminderBody(r: Reminder, time?: string): string {
  if ('day' in r) {
    const when =
      r.day === 0 ? "Aujourd'hui" : r.day === -1 ? 'Demain' : r.day === -2 ? 'Après-demain' : r.day === -7 ? 'Dans une semaine' : `Dans ${-r.day} jours`
    return time ? `${when} à ${formatTime(time)}` : when
  }
  const t = time ? formatTime(time) : ''
  const m = r.before
  if (m === 0) return `C'est l'heure · ${t}`
  if (m < 60) return `Dans ${m} min · ${t}`
  if (m < 1440) return `Dans ${m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`} · ${t}`
  if (m === 1440) return `Demain à ${t}`
  return `Dans ${Math.round(m / 1440)} jours, à ${t}`
}

/** « 3 tâches », « 1 tâche », « Aucune tâche ». */
export function tasksCount(n: number): string {
  return n === 0 ? 'Aucune tâche' : `${n} tâche${n > 1 ? 's' : ''}`
}
