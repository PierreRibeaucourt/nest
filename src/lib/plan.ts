import { addDays, capitalize, dayName, dayNumber, daysBetween, weekStartOf } from './dates'
import { currentInstance, indexOccurrences, instancesBetween, makeInstance, type Instance } from './recurrence'
import type { Occurrence, Task } from './types'

/** Ce que montrent les écrans : la liste par jour, l'agenda, le bilan. Pur, testé. */

export interface Group {
  id: string
  label: string
  items: Instance[]
  late?: boolean
}

export interface TaskList {
  groups: Group[]
  /** Les tâches du jour (faites aujourd'hui comprises) : l'anneau et la fête de fin de journée. */
  today: { done: number; total: number }
}

const resolved = (i: Instance) => (i.done || i.skipped ? 1 : 0)

/** À faire d'abord, urgentes en tête, puis par date et par heure ; les faites en bas. */
export function compareInstances(a: Instance, b: Instance): number {
  return (
    resolved(a) - resolved(b) ||
    (resolved(a) ? (a.occ?.doneAt ?? 0) - (b.occ?.doneAt ?? 0) : 0) ||
    (b.task.urgent ? 1 : 0) - (a.task.urgent ? 1 : 0) ||
    (a.date ?? '').localeCompare(b.date ?? '') ||
    (a.task.time ?? '99:99').localeCompare(b.task.time ?? '99:99') ||
    a.task.createdAt - b.task.createdAt
  )
}

const alive = (t: Task) => !t.deleted

export function buildTaskList(tasks: Task[], occs: Occurrence[], day: string, categoryId?: string): TaskList {
  const idx = indexOccurrences(occs)
  const tomorrow = addDays(day, 1)
  const groups = new Map<string, Group>()
  const rank = new Map<string, string>()
  const put = (id: string, label: string, sort: string, inst: Instance, late = false) => {
    let g = groups.get(id)
    if (!g) {
      groups.set(id, (g = { id, label, items: [], late }))
      rank.set(id, sort)
    }
    g.items.push(inst)
  }
  const place = (inst: Instance) => {
    const d = inst.date
    if (d === null) put('someday', 'Un de ces jours', '9', inst)
    else if (d < day) put('late', 'En retard', '0', inst, true)
    else if (d === day) put('today', "Aujourd'hui", '1', inst)
    else if (d === tomorrow) put('tomorrow', 'Demain', '2', inst)
    else if (daysBetween(day, d) < 7) put(`day:${d}`, `${capitalize(dayName(d))} ${dayNumber(d)}`, `3${d}`, inst)
    else put('later', 'Plus tard', '8', inst)
  }

  for (const task of tasks) {
    if (!alive(task) || (categoryId && task.categoryId !== categoryId)) continue
    const cur = currentInstance(task, idx, day)
    if (cur) place(cur)
    for (const o of idx.get(task.id)?.values() ?? []) {
      if (o.status === 'done' && o.doneOn === day && o.key !== cur?.key) {
        put('today', "Aujourd'hui", '1', { ...makeInstance(task, o.key, o), date: day })
      }
    }
  }

  const list = [...groups.values()].sort((a, b) => rank.get(a.id)!.localeCompare(rank.get(b.id)!))
  for (const g of list) g.items.sort(compareInstances)
  const todayItems = groups.get('today')?.items ?? []
  return { groups: list, today: { done: todayItems.filter((i) => i.done).length, total: todayItems.length } }
}

/**
 * Les fois de toutes les tâches entre deux dates, rangées par jour et triées. Avec `day` (aujourd'hui),
 * une fois passée et jamais faite n'apparaît que si c'est la dernière manquée : les plus anciennes
 * sont oubliées, comme dans la liste.
 */
export function instancesByDay(tasks: Task[], occs: Occurrence[], from: string, to: string, day?: string): Map<string, Instance[]> {
  const idx = indexOccurrences(occs)
  const byDay = new Map<string, Instance[]>()
  for (const task of tasks) {
    if (!alive(task)) continue
    const late = day ? currentInstance(task, idx, day)?.key : undefined
    for (const inst of instancesBetween(task, idx, from, to)) {
      if (day && inst.date! < day && !inst.done && !inst.skipped && inst.key !== late) continue
      const list = byDay.get(inst.date!) ?? []
      list.push(inst)
      byDay.set(inst.date!, list)
    }
  }
  for (const list of byDay.values()) list.sort(compareInstances)
  return byDay
}

/** Les jours affichés pour un mois : du lundi avant le 1er au dimanche après le dernier. */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`
  const start = weekStartOf(first)
  const [y, m] = month.split('-').map(Number)
  const last = addDays(`${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, '0')}-01`, -1)
  const end = addDays(weekStartOf(last), 6)
  const days: string[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d)
  return days
}

// --- Bilan de la semaine ------------------------------------------------------------

export interface WeekReview {
  from: string
  to: string
  total: number
  byCategory: { categoryId?: string; count: number }[]
  bestDay?: { date: string; count: number }
  urgent: number
  /** Les listes bouclées en entier (valises…), avec leur nombre de sous-tâches. */
  packed: { title: string; count: number }[]
}

export function weekReview(tasks: Task[], occs: Occurrence[], weekStart: string): WeekReview {
  const to = addDays(weekStart, 6)
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const done = occs.filter((o) => !o.deleted && o.status === 'done' && o.doneOn && o.doneOn >= weekStart && o.doneOn <= to)
  const cats = new Map<string | undefined, number>()
  const days = new Map<string, number>()
  let urgent = 0
  const packed: WeekReview['packed'] = []
  for (const o of done) {
    const t = byId.get(o.taskId)
    cats.set(t?.categoryId, (cats.get(t?.categoryId) ?? 0) + 1)
    days.set(o.doneOn!, (days.get(o.doneOn!) ?? 0) + 1)
    if (t?.urgent) urgent++
    if (t && t.subtasks.length >= 3 && t.subtasks.every((s) => o.checked?.includes(s.id))) {
      packed.push({ title: t.title, count: t.subtasks.length })
    }
  }
  let bestDay: WeekReview['bestDay']
  for (const [date, count] of days) {
    if (count >= 2 && (!bestDay || count > bestDay.count)) bestDay = { date, count }
  }
  return {
    from: weekStart,
    to,
    total: done.length,
    byCategory: [...cats].map(([categoryId, count]) => ({ categoryId, count })).sort((a, b) => b.count - a.count),
    bestDay,
    urgent,
    packed,
  }
}
