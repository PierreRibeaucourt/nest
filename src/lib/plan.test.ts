import { describe, expect, it } from 'vitest'
import { buildTaskList, instancesByDay, monthGrid, weekReview } from './plan'
import { occId, ONCE } from './recurrence'
import { planNotifications, GUARD_ID } from './schedule'
import { clockBefore, describeReminder, describeRepeat, reminderBody, sortReminders } from './texts'
import type { Occurrence, Task } from './types'

let n = 0
const T = (over: Partial<Task> = {}): Task => ({
  id: `t${++n}`,
  title: `Tâche ${n}`,
  reminders: [],
  subtasks: [],
  createdAt: n,
  updatedAt: 0,
  ...over,
})
const O = (task: Task, key: string, over: Partial<Occurrence> = {}): Occurrence => ({
  id: occId(task.id, key),
  taskId: task.id,
  key,
  updatedAt: 0,
  ...over,
})

const DAY = '2026-12-18' // vendredi

describe('liste par jour', () => {
  const linge = T({ title: 'Linge blanc', date: '2026-12-02', repeat: { unit: 'week', every: 1, weekdays: [3] } })
  const valise = T({ title: 'Valise', date: DAY, urgent: true })
  const aspi = T({ title: 'Aspirateur', date: DAY, time: '18:00' })
  const plantes = T({ title: 'Plantes', date: DAY, repeat: { unit: 'week', every: 1, weekdays: [5] } })
  const dentiste = T({ title: 'Dentiste', date: '2026-12-19', time: '10:30', categoryId: 'rdv' })
  const coiffeur = T({ title: 'Coiffeur', date: '2026-12-22' })
  const frigo = T({ title: 'Frigo', date: '2026-12-27' })
  const armoire = T({ title: 'Armoire' })
  const tasks = [linge, valise, aspi, plantes, dentiste, coiffeur, frigo, armoire]
  const occs = [
    O(linge, '2026-12-09', { status: 'done', doneOn: '2026-12-09' }),
    O(plantes, DAY, { status: 'done', doneOn: DAY, doneAt: 5 }),
  ]

  it('range chaque tâche à son jour', () => {
    const { groups } = buildTaskList(tasks, occs, DAY)
    expect(groups.map((g) => [g.label, g.items.map((i) => i.task.title)])).toEqual([
      ['En retard', ['Linge blanc']],
      ["Aujourd'hui", ['Valise', 'Aspirateur', 'Plantes']],
      ['Demain', ['Dentiste']],
      ['Mardi 22', ['Coiffeur']],
      // Les plantes, faites aujourd'hui, reviennent vendredi prochain.
      ['Plus tard', ['Plantes', 'Frigo']],
      ['Un de ces jours', ['Armoire']],
    ])
  })

  it('compte les tâches du jour, faites comprises', () => {
    expect(buildTaskList(tasks, occs, DAY).today).toEqual({ done: 1, total: 3 })
  })

  it('une récurrente faite aujourd’hui reste barrée et réapparaît à sa prochaine date', () => {
    const { groups } = buildTaskList([plantes], occs, DAY)
    expect(groups.map((g) => [g.id, g.items.map((i) => i.done)])).toEqual([['today', [true]], ['later', [false]]])
  })

  it('une tâche en retard faite aujourd’hui compte dans la journée', () => {
    const done = [O(linge, '2026-12-16', { status: 'done', doneOn: DAY })]
    const list = buildTaskList([linge], done, DAY)
    expect(list.groups[0]).toMatchObject({ id: 'today' })
    expect(list.today).toEqual({ done: 1, total: 1 })
  })

  it('filtre par catégorie', () => {
    const { groups } = buildTaskList(tasks, occs, DAY, 'rdv')
    expect(groups.map((g) => g.label)).toEqual(['Demain'])
  })
})

describe('agenda', () => {
  it('une grille de semaines entières, du lundi au dimanche', () => {
    const g = monthGrid('2026-12')
    expect(g[0]).toBe('2026-11-30')
    expect(g.at(-1)).toBe('2027-01-03')
    expect(g.length).toBe(35)
  })

  it('les tâches de chaque jour', () => {
    const t = T({ date: '2026-12-02', repeat: { unit: 'week', every: 1, weekdays: [3] } })
    const u = T({ date: '2026-12-16', urgent: true })
    const byDay = instancesByDay([t, u], [], '2026-12-14', '2026-12-20')
    expect([...byDay.keys()]).toEqual(['2026-12-16'])
    expect(byDay.get('2026-12-16')!.map((i) => i.task.id)).toEqual([u.id, t.id])
  })

  it('seule la dernière fois manquée reste dans le passé', () => {
    const t = T({ date: '2026-12-02', repeat: { unit: 'week', every: 1, weekdays: [3] } })
    const occs = [O(t, '2026-12-09', { status: 'done', doneOn: '2026-12-09' })]
    const byDay = instancesByDay([t], occs, '2026-11-30', '2026-12-27', DAY)
    expect([...byDay.keys()]).toEqual(['2026-12-09', '2026-12-16', '2026-12-23'])
    expect(byDay.get('2026-12-09')![0].done).toBe(true)
    expect(byDay.get('2026-12-16')![0].done).toBe(false)
  })
})

describe('bilan de la semaine', () => {
  it('compte par catégorie, la plus grosse journée, les urgences et les listes bouclées', () => {
    const a = T({ categoryId: 'menage' })
    const b = T({ categoryId: 'lessive', urgent: true })
    const v = T({ categoryId: 'valises', subtasks: [{ id: 's1', text: 'a' }, { id: 's2', text: 'b' }, { id: 's3', text: 'c' }] })
    const occs = [
      O(a, '2026-12-14', { status: 'done', doneOn: '2026-12-17' }),
      O(a, '2026-12-16', { status: 'done', doneOn: '2026-12-17' }),
      O(b, ONCE, { status: 'done', doneOn: '2026-12-17' }),
      O(v, ONCE, { status: 'done', doneOn: '2026-12-18', checked: ['s1', 's2', 's3'] }),
      O(a, '2026-12-21', { status: 'done', doneOn: '2026-12-21' }),
      O(b, '2026-12-15', { status: 'skipped', doneOn: '2026-12-15' }),
    ]
    const r = weekReview([a, b, v], occs, '2026-12-14')
    expect(r.total).toBe(4)
    expect(r.byCategory).toEqual([
      { categoryId: 'menage', count: 2 },
      { categoryId: 'lessive', count: 1 },
      { categoryId: 'valises', count: 1 },
    ])
    expect(r.bestDay).toEqual({ date: '2026-12-17', count: 3 })
    expect(r.urgent).toBe(1)
    expect(r.packed).toEqual([{ title: v.title, count: 3 }])
  })
})

describe('textes', () => {
  const s = '2026-12-16'
  it('la règle en clair', () => {
    expect(describeRepeat(undefined, s)).toBe('Une seule fois')
    expect(describeRepeat({ unit: 'day', every: 1 }, s)).toBe('Tous les jours')
    expect(describeRepeat({ unit: 'day', every: 3 }, s)).toBe('Tous les 3 jours')
    expect(describeRepeat({ unit: 'week', every: 1, weekdays: [3] }, s)).toBe('Tous les mercredis')
    expect(describeRepeat({ unit: 'week', every: 1 }, s)).toBe('Tous les mercredis')
    expect(describeRepeat({ unit: 'week', every: 1, weekdays: [1, 4] }, s)).toBe('Tous les lundis et jeudis')
    expect(describeRepeat({ unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] }, s)).toBe('Chaque semaine, du lundi au vendredi')
    expect(describeRepeat({ unit: 'week', every: 2, weekdays: [6] }, s)).toBe('Toutes les 2 semaines, le samedi')
    expect(describeRepeat({ unit: 'month', every: 1 }, '2026-12-01')).toBe('Tous les mois, le 1er')
    expect(describeRepeat({ unit: 'month', every: 1, monthly: 'weekday' }, '2026-12-12')).toBe('Tous les mois, le deuxième samedi')
    expect(describeRepeat({ unit: 'year', every: 1 }, '2026-03-12')).toBe('Tous les ans, le 12 mars')
    expect(describeRepeat({ unit: 'day', every: 15, from: 'done' }, s)).toBe('Tous les 15 jours après la dernière fois')
    expect(describeRepeat({ unit: 'week', every: 1, weekdays: [3], until: '2027-03-31' }, s)).toBe(
      "Tous les mercredis, jusqu'au 31 mars 2027",
    )
  })

  it('les rappels en clair', () => {
    const h = { morning: '08:00', evening: '20:30' }
    expect(describeReminder({ before: 0 }, h)).toBe("À l'heure")
    expect(describeReminder({ before: 10 }, h)).toBe('10 min avant')
    expect(describeReminder({ before: 60 }, h)).toBe('1 h avant')
    expect(describeReminder({ day: 0 }, h)).toBe('Le matin même à 8 h')
    expect(describeReminder({ day: -1 }, h)).toBe('La veille à 20 h 30')
    expect(reminderBody({ before: 10 }, '18:00')).toBe('Dans 10 min · 18:00')
    expect(reminderBody({ before: 90 }, '18:00')).toBe('Dans 1 h 30 · 18:00')
    expect(reminderBody({ day: -1 })).toBe('Demain')
  })

  it('les rappels à un moment choisi', () => {
    const h = { morning: '08:00', evening: '20:30' }
    expect(describeReminder({ day: 0, at: '07:15' }, h)).toBe('Le jour même à 7 h 15')
    expect(describeReminder({ day: -1, at: '21:00' }, h)).toBe('La veille à 21 h')
    expect(describeReminder({ day: -2 }, h)).toBe('2 jours avant à 20 h 30')
    expect(describeReminder({ day: -7, at: '09:00' }, h)).toBe('Une semaine avant à 9 h')
    expect(reminderBody({ day: -2 }, '10:00')).toBe('Après-demain à 10:00')
    expect(reminderBody({ day: -7 })).toBe('Dans une semaine')
    expect(clockBefore('18:00', 30)).toBe('17:30')
    expect(clockBefore('00:20', 30)).toBe('23:50')
  })

  it('les rappels rangés du plus proche au plus tôt, un seul par moment', () => {
    const h = { morning: '08:00', evening: '20:00' }
    const list = sortReminders([{ day: -1 }, { before: 0 }, { day: 0, at: '13:00' }, { before: 60 }, { day: -2, at: '09:00' }], '14:00', h)
    expect(list).toEqual([{ before: 0 }, { day: 0, at: '13:00' }, { day: -1 }, { day: -2, at: '09:00' }])
  })
})

describe('notifications programmées', () => {
  const prefs = { morning: '08:00', evening: '20:00', review: { weekday: 7, time: '19:00' } }
  const now = new Date(2026, 11, 18, 9, 0)

  it('heure, matin, veille, bilan du dimanche et alarme de garde', () => {
    const aspi = T({ title: 'Aspirateur', date: DAY, time: '18:00', reminders: [{ before: 10 }] })
    const dentiste = T({ title: 'Dentiste', date: '2026-12-19', reminders: [{ day: -1 }, { day: 0 }] })
    const passe = T({ title: 'Passé', date: DAY, time: '08:30', reminders: [{ before: 0 }] })
    const plan = planNotifications([aspi, dentiste, passe], [], now, prefs)
    const shown = plan.map((p) => [p.kind, p.title, p.at.toISOString(), p.body])
    expect(shown.slice(0, 4)).toEqual([
      ['task', 'Aspirateur', new Date(2026, 11, 18, 17, 50).toISOString(), 'Dans 10 min · 18:00'],
      ['task', 'Dentiste', new Date(2026, 11, 18, 20, 0).toISOString(), 'Demain'],
      ['task', 'Dentiste', new Date(2026, 11, 19, 8, 0).toISOString(), "Aujourd'hui"],
      ['review', 'Ta semaine dans Nest', new Date(2026, 11, 20, 19, 0).toISOString(), 'Viens voir tout ce que tu as fait.'],
    ])
    expect(plan.at(-1)).toMatchObject({ id: GUARD_ID, kind: 'guard' })
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length)
  })

  it('rien pour une tâche faite, et les récurrentes sur 30 jours', () => {
    const t = T({ date: DAY, time: '18:00', reminders: [{ before: 0 }], repeat: { unit: 'day', every: 1 } })
    const plan = planNotifications([t], [O(t, DAY, { status: 'done', doneOn: DAY })], now, { ...prefs, review: null })
    const tasks = plan.filter((p) => p.kind === 'task')
    expect(tasks[0].at).toEqual(new Date(2026, 11, 19, 18, 0))
    expect(tasks.length).toBe(30)
  })

  it('un rappel deux jours avant, à son heure', () => {
    const t = T({ title: 'Valise', date: '2026-12-21', reminders: [{ day: -2, at: '09:30' }, { day: -7, at: '10:00' }] })
    const tasks = planNotifications([t], [], now, prefs).filter((p) => p.kind === 'task')
    expect(tasks.map((p) => [p.at, p.body])).toEqual([[new Date(2026, 11, 19, 9, 30), 'Après-demain']])
  })

  it('le même identifiant d’une fois à l’autre', () => {
    const t = T({ date: DAY, time: '18:00', reminders: [{ before: 0 }] })
    expect(planNotifications([t], [], now, prefs)[0].id).toBe(planNotifications([t], [], now, prefs)[0].id)
  })
})
