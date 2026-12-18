export type Collection = 'categories' | 'tasks' | 'occurrences'

export const COLLECTIONS: Collection[] = ['categories', 'tasks', 'occurrences']

/** Champs communs à tout ce qui se synchronise. */
export interface BaseRecord {
  id: string
  updatedAt: number
  /** Suppression en attente d'envoi au serveur. */
  deleted?: boolean
}

export type ColorKey = 'bleu' | 'vert' | 'ocre' | 'orange' | 'lavande' | 'rose' | 'olive' | 'ardoise' | 'brun' | 'gris'

export interface Category extends BaseRecord {
  name: string
  color: ColorKey
  order: number
}

export type RepeatUnit = 'day' | 'week' | 'month' | 'year'

export interface Repeat {
  unit: RepeatUnit
  /** Tous les 1, 2, 3… jours, semaines, mois ou ans. */
  every: number
  /** Semaines : jours choisis, 1 = lundi … 7 = dimanche. Sans rien : le jour de la date de départ. */
  weekdays?: number[]
  /** Mois : le même quantième (« le 12 ») ou le même jour de la semaine (« le deuxième samedi »). */
  monthly?: 'date' | 'weekday'
  /** « done » : la fois suivante se compte depuis le jour où c'est fait, pas sur un calendrier fixe. */
  from?: 'schedule' | 'done'
  /** Dernier jour possible, inclus. */
  until?: string
}

/**
 * Un rappel.
 * - `before` : tant de minutes avant l'heure de la tâche (0 = à l'heure pile). Seulement avec une heure.
 * - `day` : un jour par rapport à celui de la tâche (0 = le jour même, -1 = la veille… jusqu'à -7),
 *   à l'heure `at`. Sans `at` : le matin (jour même) ou le soir (avant), aux heures des réglages.
 */
export type Reminder = { before: number } | { day: number; at?: string }

export interface Subtask {
  id: string
  text: string
}

export interface Task extends BaseRecord {
  title: string
  categoryId?: string
  urgent?: boolean
  /** AAAA-MM-JJ. Sans date : « Un de ces jours ». Pour une récurrente, le jour de départ. */
  date?: string
  /** HH:MM. Sans heure : dans la journée. */
  time?: string
  repeat?: Repeat
  reminders: Reminder[]
  subtasks: Subtask[]
  createdAt: number
}

/**
 * Ce qui arrive à une tâche une fois donnée : faite, passée, reportée, sous-tâches cochées.
 * N'existe que lorsqu'il se passe quelque chose. Identifiant : `${taskId}@${key}`.
 */
export interface Occurrence extends BaseRecord {
  taskId: string
  /** Date prévue par la règle (AAAA-MM-JJ), ou « once » pour une tâche unique. */
  key: string
  status?: 'done' | 'skipped'
  doneAt?: number
  /** Jour où elle a été faite ou passée (AAAA-MM-JJ, heure locale). */
  doneOn?: string
  /** Reportée à ce jour-là (récurrentes ; une tâche unique change simplement de date). */
  movedTo?: string
  /** Sous-tâches cochées cette fois-ci. */
  checked?: string[]
}

export interface RecordMap {
  categories: Category
  tasks: Task
  occurrences: Occurrence
}
