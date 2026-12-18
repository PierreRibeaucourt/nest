import {
  addDays,
  addMonths,
  daysBetween,
  fromISODate,
  maxDate,
  minDate,
  nthWeekdayOfMonth,
  toISODate,
  weekStartOf,
  weekday,
} from './dates'
import type { Occurrence, Repeat, Task } from './types'

/**
 * Le moteur des tâches : quand une tâche tombe, laquelle est à faire maintenant, ce qui est en retard.
 * Tout est pur (aucune lecture de la base, aucune date du jour implicite) et testé.
 */

export const ONCE = 'once'
export const occId = (taskId: string, key: string) => `${taskId}@${key}`

/** Une tâche à une date donnée, avec ce qui lui est arrivé. */
export interface Instance {
  task: Task
  /** Identifiant de l'occurrence (qu'elle existe déjà ou non). */
  id: string
  /** Date prévue par la règle, ou « once ». */
  key: string
  /** Date où elle s'affiche : la date prévue, ou celle du report. Null : sans date. */
  date: string | null
  occ?: Occurrence
  done: boolean
  skipped: boolean
  /** Fois future d'une tâche « après la dernière fois », supposée faite à temps. */
  projected?: boolean
}

export type OccIndex = Map<string, Map<string, Occurrence>>

/** Occurrences rangées par tâche puis par clé. */
export function indexOccurrences(occs: Occurrence[]): OccIndex {
  const idx: OccIndex = new Map()
  for (const o of occs) {
    if (o.deleted) continue
    let m = idx.get(o.taskId)
    if (!m) idx.set(o.taskId, (m = new Map()))
    m.set(o.key, o)
  }
  return idx
}

const occsOf = (idx: OccIndex, taskId: string) => idx.get(taskId) ?? new Map<string, Occurrence>()

export function makeInstance(task: Task, key: string, occ?: Occurrence, projected = false): Instance {
  const date = key === ONCE ? (task.date ?? null) : (occ?.movedTo ?? key)
  return {
    task,
    id: occId(task.id, key),
    key,
    date,
    occ,
    done: occ?.status === 'done',
    skipped: occ?.status === 'skipped',
    projected,
  }
}

export const isFloating = (r?: Repeat) => !!r && r.from === 'done'
const every = (r: Repeat) => Math.max(1, Math.floor(r.every || 1))

/** Jour de départ d'une récurrente : sa date, sinon le jour de sa création. */
export function startOf(task: Task): string {
  return task.date ?? toISODate(new Date(task.createdAt || Date.now()))
}

/** Une période de la règle, en jours, pour borner les recherches. */
function span(r: Repeat): number {
  const n = every(r)
  if (r.unit === 'day') return n
  if (r.unit === 'week') return 7 * n
  if (r.unit === 'month') return 31 * n
  return 366 * n
}

/** Ajoute une période de la règle à une date. */
export function addPeriod(date: string, r: Repeat): string {
  const n = every(r)
  if (r.unit === 'day') return addDays(date, n)
  if (r.unit === 'week') return addDays(date, 7 * n)
  if (r.unit === 'month') return addMonths(date, n)
  return addMonths(date, 12 * n)
}

/**
 * Les dates prévues par une règle à calendrier fixe, entre from et to inclus.
 * (Pour une règle « après la dernière fois », voir floatingKey.)
 */
export function scheduleDates(task: Task, from: string, to: string, limit = 2000): string[] {
  const r = task.repeat
  if (!r) return []
  const start = startOf(task)
  const lo = maxDate(from, start)
  const hi = r.until ? minDate(to, r.until) : to
  if (lo > hi) return []
  const n = every(r)
  const out: string[] = []
  const push = (d: string) => {
    if (d >= lo && d <= hi && out.length < limit) out.push(d)
  }

  if (r.unit === 'day') {
    const gap = daysBetween(start, lo)
    let k = Math.ceil(gap / n)
    for (let d = addDays(start, k * n); d <= hi && out.length < limit; d = addDays(start, ++k * n)) push(d)
    return out
  }

  if (r.unit === 'week') {
    const days = (r.weekdays?.length ? [...new Set(r.weekdays)] : [weekday(start)]).sort((a, b) => a - b)
    const origin = weekStartOf(start)
    let w = Math.ceil(daysBetween(origin, weekStartOf(lo)) / 7 / n) * n
    for (;;) {
      const monday = addDays(origin, w * 7)
      if (monday > hi || out.length >= limit) break
      for (const wd of days) push(addDays(monday, wd - 1))
      w += n
    }
    return out
  }

  // Mois et années : on avance mois par mois depuis le départ.
  const months = r.unit === 'year' ? 12 * n : n
  const s = fromISODate(start)
  const l = fromISODate(lo)
  const diff = (l.getFullYear() - s.getFullYear()) * 12 + (l.getMonth() - s.getMonth())
  let k = Math.max(0, Math.floor(diff / months) - 1)
  const byWeekday = r.unit === 'month' && r.monthly === 'weekday'
  const nth = Math.ceil(s.getDate() / 7)
  const wd = weekday(start)
  for (;;) {
    const total = s.getFullYear() * 12 + s.getMonth() + k * months
    const y = Math.floor(total / 12)
    const m = total - y * 12
    const first = toISODate(new Date(y, m, 1))
    if (first > hi || out.length >= limit) break
    push(byWeekday ? nthWeekdayOfMonth(y, m, wd, nth) : addMonths(start, k * months))
    k++
  }
  return out
}

/** La dernière date prévue au plus tard tel jour. */
export function lastScheduledOnOrBefore(task: Task, day: string): string | null {
  const r = task.repeat
  if (!r) return null
  const list = scheduleDates(task, addDays(day, -(span(r) + 7)), day)
  return list.at(-1) ?? null
}

/** Les prochaines dates prévues après tel jour (exclu). */
export function* scheduledAfter(task: Task, day: string): Generator<string> {
  const r = task.repeat
  if (!r) return
  let from = addDays(day, 1)
  const step = span(r) + 7
  for (let guard = 0; guard < 400; guard++) {
    const to = addDays(from, step)
    for (const d of scheduleDates(task, from, to)) yield d
    if (r.until && to >= r.until) return
    from = addDays(to, 1)
  }
}

/**
 * « Après la dernière fois » : la seule fois à venir se compte depuis la dernière faite (ou passée),
 * ou depuis la date de départ si elle n'a jamais été faite. Faite en avance, elle compte depuis
 * la date prévue ; faite en retard, depuis le jour où elle l'a été.
 */
export function floatingKey(task: Task, occs: Map<string, Occurrence>): string {
  let base: string | null = null
  for (const o of occs.values()) {
    if (!o.status || o.key === ONCE) continue
    const b = maxDate(o.key, o.doneOn ?? o.key)
    if (!base || b > base) base = b
  }
  return base ? addPeriod(base, task.repeat!) : startOf(task)
}

/**
 * La fois à faire maintenant (vue liste), ou null si la tâche est finie.
 * Récurrente : la dernière fois prévue jusqu'à aujourd'hui si elle n'est ni faite ni passée
 * (en retard ou du jour ; un oubli plus ancien ne compte plus), sinon la prochaine.
 */
export function currentInstance(task: Task, idx: OccIndex, day: string): Instance | null {
  const occs = occsOf(idx, task.id)
  if (!task.repeat) {
    const occ = occs.get(ONCE)
    return occ?.status ? null : makeInstance(task, ONCE, occ)
  }
  if (isFloating(task.repeat)) {
    const key = floatingKey(task, occs)
    if (task.repeat.until && key > task.repeat.until) return null
    return makeInstance(task, key, occs.get(key))
  }
  const last = lastScheduledOnOrBefore(task, day)
  if (last && !occs.get(last)?.status) return makeInstance(task, last, occs.get(last))
  let tries = 0
  for (const d of scheduledAfter(task, day)) {
    if (!occs.get(d)?.status) return makeInstance(task, d, occs.get(d))
    if (++tries > 500) break
  }
  return null
}

/**
 * Toutes les fois qui s'affichent entre deux dates (agenda, rappels), faites ou non.
 * Une fois reportée s'affiche au jour du report. Une tâche « après la dernière fois » montre
 * ses fois faites au jour où elles l'ont été, la prochaine, puis les suivantes supposées faites à temps.
 */
export function instancesBetween(task: Task, idx: OccIndex, from: string, to: string): Instance[] {
  const occs = occsOf(idx, task.id)
  const inRange = (d: string | null): d is string => !!d && d >= from && d <= to
  const out: Instance[] = []

  if (!task.repeat) {
    const inst = makeInstance(task, ONCE, occs.get(ONCE))
    if (inRange(inst.date)) out.push(inst)
    return out
  }

  if (isFloating(task.repeat)) {
    for (const o of occs.values()) {
      if (o.status && inRange(o.doneOn ?? o.key)) out.push({ ...makeInstance(task, o.key, o), date: o.doneOn ?? o.key })
    }
    const next = floatingKey(task, occs)
    const first = makeInstance(task, next, occs.get(next))
    if (inRange(first.date)) out.push(first)
    // Les suivantes partent de la prochaine, ou de son report.
    let key = maxDate(next, first.date ?? next)
    for (let i = 0; i < 400; i++) {
      key = addPeriod(key, task.repeat)
      if (key > to || (task.repeat.until && key > task.repeat.until)) break
      if (key >= from) out.push(makeInstance(task, key, undefined, true))
    }
    return out
  }

  const seen = new Set<string>()
  for (const key of scheduleDates(task, from, to)) {
    seen.add(key)
    const inst = makeInstance(task, key, occs.get(key))
    if (inRange(inst.date)) out.push(inst)
  }
  // Fois prévues ailleurs mais reportées dans la période.
  for (const o of occs.values()) {
    if (o.movedTo && !seen.has(o.key) && inRange(o.movedTo)) out.push(makeInstance(task, o.key, o))
  }
  return out
}
