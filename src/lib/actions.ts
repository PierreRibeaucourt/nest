import { put, remove } from './data'
import { today } from './dates'
import { db, live } from './db'
import { DEFAULT_CATEGORIES } from './palette'
import { ONCE, occId, type Instance } from './recurrence'
import type { Category, ColorKey, Occurrence, Repeat, Reminder, Subtask, Task } from './types'

export const uid = (): string => crypto.randomUUID()

// --- Catégories ------------------------------------------------------------------

let ensuring: Promise<void> | null = null

/** Au premier lancement : les catégories de départ (une seule fois par compte ou appareil). */
export function ensureDefaults(): Promise<void> {
  ensuring ??= (async () => {
    if (await db.meta.get('seeded')) return
    if ((await db.categories.count()) === 0) {
      await put(
        'categories',
        ...DEFAULT_CATEGORIES.map((c, i) => ({ ...c, order: i, updatedAt: 0 })),
      )
    }
    await db.meta.put({ key: 'seeded', value: true })
  })().finally(() => {
    ensuring = null
  })
  return ensuring
}

export async function createCategory(name: string, color: ColorKey): Promise<Category> {
  const cats = await live.categories()
  const cat: Category = { id: uid(), name: name.trim(), color, order: (cats.at(-1)?.order ?? -1) + 1, updatedAt: 0 }
  await put('categories', cat)
  return cat
}

export async function updateCategory(cat: Category, changes: Partial<Pick<Category, 'name' | 'color'>>) {
  await put('categories', { ...cat, ...changes, name: (changes.name ?? cat.name).trim() })
}

export async function reorderCategories(cats: Category[]) {
  await put('categories', ...cats.map((c, i) => ({ ...c, order: i })))
}

/** Ses tâches restent, sans catégorie. */
export async function deleteCategory(cat: Category) {
  const tasks = (await live.tasks()).filter((t) => t.categoryId === cat.id)
  await put('tasks', ...tasks.map((t) => ({ ...t, categoryId: undefined })))
  await remove('categories', cat.id)
}

// --- Tâches ----------------------------------------------------------------------

export interface NewTask {
  title: string
  categoryId?: string
  date?: string
  time?: string
}

export async function createTask({ title, categoryId, date, time }: NewTask): Promise<Task> {
  const task: Task = {
    id: uid(),
    title: title.trim(),
    categoryId,
    date,
    time,
    reminders: time ? [{ before: 0 }] : [],
    subtasks: [],
    createdAt: Date.now(),
    updatedAt: 0,
  }
  await put('tasks', task)
  return task
}

/** La version enregistrée d'une tâche : deux gestes rapprochés ne s'écrasent pas. */
async function fresh(task: Task): Promise<Task> {
  return (await db.tasks.get(task.id)) ?? task
}

export async function updateTask(task: Task, changes: Partial<Omit<Task, 'id'>>) {
  const next = { ...(await fresh(task)), ...changes }
  // Une récurrente a besoin d'un jour de départ.
  if (next.repeat && !next.date) next.date = today()
  await put('tasks', next)
}

/** Change l'heure : les rappels suivent (avec heure, à l'heure pile ; sans heure, aucun). */
export async function setTaskTime(task: Task, date: string | undefined, time: string | undefined) {
  const cur = await fresh(task)
  let reminders: Reminder[] = cur.reminders
  // Une heure arrive : « à l'heure » s'ajoute aux rappels du jour. Elle part : seuls ceux-là restent.
  if (!!cur.time !== !!time) reminders = time ? [{ before: 0 }, ...cur.reminders] : cur.reminders.filter((r) => 'day' in r)
  await updateTask(cur, { date, time, reminders, repeat: date ? cur.repeat : undefined })
}

export async function setRepeat(task: Task, repeat: Repeat | undefined) {
  await updateTask(task, { repeat })
}

export async function deleteTask(task: Task) {
  const occs = await db.occurrences.where('taskId').equals(task.id).toArray()
  await remove('occurrences', ...occs.map((o) => o.id))
  await remove('tasks', task.id)
}

/** Restaure une tâche supprimée (le « Annuler » du message). */
export async function restoreTask(task: Task, occs: Occurrence[]) {
  await put('tasks', { ...task, deleted: undefined })
  await put('occurrences', ...occs.map((o) => ({ ...o, deleted: undefined })))
}

export async function duplicateTask(task: Task): Promise<Task> {
  const copy: Task = {
    ...task,
    id: uid(),
    title: `${task.title} (copie)`,
    subtasks: task.subtasks.map((s) => ({ ...s, id: uid() })),
    createdAt: Date.now(),
    updatedAt: 0,
  }
  await put('tasks', copy)
  return copy
}

// --- Sous-tâches -----------------------------------------------------------------

export async function addSubtask(task: Task, text: string): Promise<Subtask> {
  const s = { id: uid(), text: text.trim() }
  const cur = await fresh(task)
  await updateTask(cur, { subtasks: [...cur.subtasks, s] })
  return s
}

export async function renameSubtask(task: Task, id: string, text: string) {
  const t = text.trim()
  if (!t) return removeSubtask(task, id)
  const cur = await fresh(task)
  await updateTask(cur, { subtasks: cur.subtasks.map((s) => (s.id === id ? { ...s, text: t } : s)) })
}

export async function removeSubtask(task: Task, id: string) {
  const cur = await fresh(task)
  await updateTask(cur, { subtasks: cur.subtasks.filter((s) => s.id !== id) })
}

export async function moveSubtask(task: Task, from: number, to: number) {
  const cur = await fresh(task)
  const list = [...cur.subtasks]
  const [s] = list.splice(from, 1)
  list.splice(to, 0, s)
  await updateTask(cur, { subtasks: list })
}

// --- Une fois donnée : faite, passée, reportée ------------------------------------

async function patchOccurrence(inst: Pick<Instance, 'task' | 'key'>, changes: Partial<Occurrence>): Promise<Occurrence> {
  const id = occId(inst.task.id, inst.key)
  const cur = await db.occurrences.get(id)
  const occ: Occurrence = {
    ...(cur && !cur.deleted ? cur : { id, taskId: inst.task.id, key: inst.key, updatedAt: 0 }),
    ...changes,
    deleted: undefined,
  }
  await put('occurrences', occ)
  return occ
}

export function completeInstance(inst: Pick<Instance, 'task' | 'key'>) {
  return patchOccurrence(inst, { status: 'done', doneAt: Date.now(), doneOn: today() })
}

export function uncompleteInstance(inst: Pick<Instance, 'task' | 'key'>) {
  return patchOccurrence(inst, { status: undefined, doneAt: undefined, doneOn: undefined })
}

export function skipInstance(inst: Pick<Instance, 'task' | 'key'>) {
  return patchOccurrence(inst, { status: 'skipped', doneAt: Date.now(), doneOn: today() })
}

/** Reporter : une tâche unique change de date ; une récurrente déplace cette fois-ci seulement. */
export async function postponeInstance(inst: Pick<Instance, 'task' | 'key'>, date: string) {
  if (inst.key === ONCE) return updateTask(inst.task, { date })
  await patchOccurrence(inst, { movedTo: date === inst.key ? undefined : date })
}

/** Coche ou décoche une sous-tâche ; dit si toutes le sont maintenant. */
export async function toggleSubtask(inst: Pick<Instance, 'task' | 'key'>, subId: string): Promise<boolean> {
  const saved = await db.occurrences.get(occId(inst.task.id, inst.key))
  const checked = new Set(saved && !saved.deleted ? (saved.checked ?? []) : [])
  if (checked.has(subId)) checked.delete(subId)
  else checked.add(subId)
  const ids = (await fresh(inst.task)).subtasks.map((s) => s.id)
  await patchOccurrence(inst, { checked: ids.filter((i) => checked.has(i)) })
  return ids.length > 0 && ids.every((i) => checked.has(i))
}
