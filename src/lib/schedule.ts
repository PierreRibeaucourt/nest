import { addDays, at, toISODate, weekday } from './dates'
import { indexOccurrences, instancesBetween } from './recurrence'
import { reminderBody, type ReminderHours } from './texts'
import type { Occurrence, Reminder, Task } from './types'

/**
 * Les notifications à programmer dans le téléphone pour les jours qui viennent.
 * Pur : l'app les recalcule et les reprogramme à chaque ouverture et à chaque changement.
 */

export interface PlanPrefs extends ReminderHours {
  /** Bilan de la semaine : jour (1 = lundi … 7 = dimanche) et heure, ou null pour ne pas l'envoyer. */
  review: { weekday: number; time: string } | null
}

export interface Planned {
  id: number
  at: Date
  title: string
  body: string
  kind: 'task' | 'review' | 'guard'
  /** Pour « Fait » et « Dans 1 h » depuis la notification. */
  taskId?: string
  key?: string
}

/** Fenêtre programmée d'avance : au-delà, l'alarme de garde demande d'ouvrir l'app. */
export const WINDOW_DAYS = 30
/** Android garde environ 500 alarmes par app : on reste en dessous. */
export const MAX_ALARMS = 400

export const GUARD_ID = 1

/** Identifiant entier stable (Android en demande un), le même d'une reprogrammation à l'autre. */
export function stableId(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  // Positif, et jamais 0 ni 1 (réservés).
  return ((h >>> 1) % 2_000_000_000) + 10
}

function fireTime(r: Reminder, date: string, time: string | undefined, hours: ReminderHours): Date | null {
  if ('day' in r) return r.day === 0 ? at(date, hours.morning) : at(addDays(date, -1), hours.evening)
  if (!time) return null
  return new Date(at(date, time).getTime() - r.before * 60_000)
}

export function planNotifications(tasks: Task[], occs: Occurrence[], now: Date, prefs: PlanPrefs): Planned[] {
  const idx = indexOccurrences(occs)
  const from = toISODate(now)
  // Un rappel « la veille » d'une tâche du jour d'après la fenêtre tombe encore dedans.
  const to = addDays(from, WINDOW_DAYS + 1)
  const limit = new Date(at(addDays(from, WINDOW_DAYS), '23:59'))
  const out: Planned[] = []

  for (const task of tasks) {
    if (task.deleted || !task.reminders.length) continue
    for (const inst of instancesBetween(task, idx, from, to)) {
      if (inst.done || inst.skipped || inst.projected || !inst.date) continue
      for (const r of task.reminders) {
        const when = fireTime(r, inst.date, task.time, prefs)
        if (!when || when <= now || when > limit) continue
        out.push({
          id: stableId(`${inst.id}|${JSON.stringify(r)}`),
          at: when,
          title: task.urgent ? `Urgent · ${task.title}` : task.title,
          body: reminderBody(r, task.time),
          kind: 'task',
          taskId: task.id,
          key: inst.key,
        })
      }
    }
  }

  if (prefs.review) {
    for (let i = 0; i <= WINDOW_DAYS; i++) {
      const d = addDays(from, i)
      if (weekday(d) !== prefs.review.weekday) continue
      const when = at(d, prefs.review.time)
      if (when <= now) continue
      out.push({
        id: stableId(`review|${d}`),
        at: when,
        title: 'Ta semaine dans Nest',
        body: 'Viens voir tout ce que tu as fait.',
        kind: 'review',
      })
    }
  }

  out.sort((a, b) => a.at.getTime() - b.at.getTime())
  const kept = out.slice(0, MAX_ALARMS - 1)

  if (tasks.some((t) => !t.deleted && t.reminders.length)) {
    const guardAt = kept.length === MAX_ALARMS - 1 ? new Date(kept.at(-1)!.at.getTime() + 60_000) : at(addDays(from, WINDOW_DAYS), '10:00')
    kept.push({
      id: GUARD_ID,
      at: guardAt,
      title: 'Nest',
      body: 'Ouvre Nest pour garder tes rappels.',
      kind: 'guard',
    })
  }
  return kept
}
