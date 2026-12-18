import Dexie, { type Table } from 'dexie'
import type { Category, Collection, Occurrence, RecordMap, Task } from './types'

export interface OutboxEntry {
  key: string
  collection: Collection
  id: string
  /** Change à chaque écriture : une entrée n'est retirée que si elle n'a pas bougé pendant l'envoi. */
  stamp: string
  /** Envoi en bloc de tout l'appareil : le serveur garde la plus récente de sa version et de celle-ci. */
  merge?: 1
}

export interface MetaRow {
  key: string
  value: unknown
}

class NestDB extends Dexie {
  declare categories: Table<Category, string>
  declare tasks: Table<Task, string>
  declare occurrences: Table<Occurrence, string>
  declare outbox: Table<OutboxEntry, string>
  declare meta: Table<MetaRow, string>

  constructor() {
    super('nest')
    this.version(1).stores({
      categories: 'id, order',
      tasks: 'id',
      occurrences: 'id, taskId, doneOn',
      outbox: 'key',
      meta: 'key',
    })
  }
}

export const db = new NestDB()

export function coll<C extends Collection>(c: C): Table<RecordMap[C], string> {
  return db.table(c) as Table<RecordMap[C], string>
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

export async function clearLocalData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
}

const alive = <T extends { deleted?: boolean }>(r: T) => !r.deleted

export const live = {
  categories: async () => (await db.categories.filter(alive).toArray()).sort((a, b) => a.order - b.order),
  tasks: () => db.tasks.filter(alive).toArray(),
  occurrences: () => db.occurrences.filter(alive).toArray(),
}
