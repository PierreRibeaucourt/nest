import { describe, expect, it } from 'vitest'
import {
  currentInstance,
  floatingKey,
  indexOccurrences,
  instancesBetween,
  occId,
  scheduleDates,
  ONCE,
} from './recurrence'
import type { Occurrence, Repeat, Task } from './types'

// Le 18 décembre 2026 est un vendredi ; le 16, un mercredi.
const T = (over: Partial<Task> = {}): Task => ({
  id: 't',
  title: 'Tâche',
  reminders: [],
  subtasks: [],
  createdAt: 0,
  updatedAt: 0,
  ...over,
})
const O = (key: string, over: Partial<Occurrence> = {}, taskId = 't'): Occurrence => ({
  id: occId(taskId, key),
  taskId,
  key,
  updatedAt: 0,
  ...over,
})
const rep = (r: Partial<Repeat>): Repeat => ({ unit: 'week', every: 1, ...r })
const idx = (...o: Occurrence[]) => indexOccurrences(o)

describe('dates prévues', () => {
  it('tous les 3 jours', () => {
    const t = T({ date: '2026-12-01', repeat: rep({ unit: 'day', every: 3 }) })
    expect(scheduleDates(t, '2026-12-05', '2026-12-12')).toEqual(['2026-12-07', '2026-12-10'])
  })

  it('tous les mercredis', () => {
    const t = T({ date: '2026-12-02', repeat: rep({ weekdays: [3] }) })
    expect(scheduleDates(t, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-02',
      '2026-12-09',
      '2026-12-16',
      '2026-12-23',
      '2026-12-30',
    ])
  })

  it('le jour de la date de départ quand aucun jour n’est choisi', () => {
    const t = T({ date: '2026-12-02', repeat: rep({}) })
    expect(scheduleDates(t, '2026-12-03', '2026-12-10')).toEqual(['2026-12-09'])
  })

  it('toutes les 2 semaines, le samedi', () => {
    const t = T({ date: '2026-12-05', repeat: rep({ every: 2, weekdays: [6] }) })
    expect(scheduleDates(t, '2026-12-01', '2027-01-10')).toEqual(['2026-12-05', '2026-12-19', '2027-01-02'])
    // Une fenêtre qui commence une semaine « creuse ».
    expect(scheduleDates(t, '2026-12-08', '2026-12-31')).toEqual(['2026-12-19'])
  })

  it('plusieurs jours par semaine, jamais avant le départ', () => {
    const t = T({ date: '2026-12-02', repeat: rep({ weekdays: [4, 1] }) })
    expect(scheduleDates(t, '2026-11-30', '2026-12-10')).toEqual(['2026-12-03', '2026-12-07', '2026-12-10'])
  })

  it('tous les mois le 31 : le dernier jour des mois plus courts', () => {
    const t = T({ date: '2026-01-31', repeat: rep({ unit: 'month' }) })
    expect(scheduleDates(t, '2026-02-01', '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30'])
  })

  it('le deuxième samedi du mois', () => {
    const t = T({ date: '2026-12-12', repeat: rep({ unit: 'month', monthly: 'weekday' }) })
    expect(scheduleDates(t, '2026-12-13', '2027-02-28')).toEqual(['2027-01-09', '2027-02-13'])
  })

  it('le dernier mardi du mois', () => {
    const t = T({ date: '2026-12-29', repeat: rep({ unit: 'month', monthly: 'weekday' }) })
    expect(scheduleDates(t, '2027-01-01', '2027-03-31')).toEqual(['2027-01-26', '2027-02-23', '2027-03-30'])
  })

  it('tous les 3 mois', () => {
    const t = T({ date: '2026-12-18', repeat: rep({ unit: 'month', every: 3 }) })
    expect(scheduleDates(t, '2027-01-01', '2027-12-31')).toEqual(['2027-03-18', '2027-06-18', '2027-09-18', '2027-12-18'])
  })

  it('tous les ans, un 29 février', () => {
    const t = T({ date: '2028-02-29', repeat: rep({ unit: 'year' }) })
    expect(scheduleDates(t, '2028-03-01', '2032-12-31')).toEqual([
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29',
    ])
  })

  it('s’arrête à la date de fin', () => {
    const t = T({ date: '2026-12-02', repeat: rep({ weekdays: [3], until: '2026-12-16' }) })
    expect(scheduleDates(t, '2026-12-01', '2026-12-31')).toEqual(['2026-12-02', '2026-12-09', '2026-12-16'])
  })
})

describe('la fois à faire maintenant', () => {
  const linge = T({ date: '2026-12-02', repeat: rep({ weekdays: [3] }) })
  const day = '2026-12-18'

  it('un oubli reste en retard', () => {
    const cur = currentInstance(linge, idx(O('2026-12-02', { status: 'done' }), O('2026-12-09', { status: 'done' })), day)
    expect(cur?.key).toBe('2026-12-16')
    expect(cur?.date).toBe('2026-12-16')
  })

  it('les retards ne s’empilent pas : seul le dernier oubli compte', () => {
    expect(currentInstance(linge, idx(), day)?.key).toBe('2026-12-16')
  })

  it('une fois faite, on passe à la suivante', () => {
    expect(currentInstance(linge, idx(O('2026-12-16', { status: 'done' })), day)?.key).toBe('2026-12-23')
    expect(currentInstance(linge, idx(O('2026-12-16', { status: 'skipped' })), day)?.key).toBe('2026-12-23')
  })

  it('un oubli plus ancien ne revient pas', () => {
    expect(currentInstance(linge, idx(O('2026-12-16', { status: 'done' })), day)?.key).toBe('2026-12-23')
  })

  it('faite en avance : on saute à la suivante', () => {
    const o = idx(O('2026-12-16', { status: 'done' }), O('2026-12-23', { status: 'done', doneOn: '2026-12-18' }))
    expect(currentInstance(linge, o, day)?.key).toBe('2026-12-30')
  })

  it('le jour même', () => {
    expect(currentInstance(linge, idx(), '2026-12-23')?.date).toBe('2026-12-23')
  })

  it('reportée : elle s’affiche au jour du report', () => {
    const cur = currentInstance(linge, idx(O('2026-12-16', { movedTo: '2026-12-19' })), day)
    expect(cur?.key).toBe('2026-12-16')
    expect(cur?.date).toBe('2026-12-19')
  })

  it('une tâche unique, faite ou non', () => {
    const valise = T({ date: '2026-12-18' })
    expect(currentInstance(valise, idx(), day)?.date).toBe('2026-12-18')
    expect(currentInstance(valise, idx(O(ONCE, { status: 'done' })), day)).toBeNull()
    expect(currentInstance(T(), idx(), day)?.date).toBeNull()
  })

  it('finie après sa date de fin', () => {
    const t = T({ date: '2026-12-02', repeat: rep({ weekdays: [3], until: '2026-12-09' }) })
    expect(currentInstance(t, idx(O('2026-12-09', { status: 'done' })), day)).toBeNull()
  })
})

describe('après la dernière fois', () => {
  const frigo = T({ date: '2026-12-01', repeat: rep({ unit: 'day', every: 15, from: 'done' }) })

  it('jamais faite : la date de départ', () => {
    expect(floatingKey(frigo, new Map())).toBe('2026-12-01')
  })

  it('faite en retard : 15 jours après le jour où elle l’a été', () => {
    const o = idx(O('2026-12-01', { status: 'done', doneOn: '2026-12-03' }))
    expect(currentInstance(frigo, o, '2026-12-05')?.key).toBe('2026-12-18')
  })

  it('faite en avance : 15 jours après la date prévue', () => {
    const o = idx(O('2026-12-18', { status: 'done', doneOn: '2026-12-10' }))
    expect(currentInstance(frigo, o, '2026-12-10')?.key).toBe('2027-01-02')
  })

  it('l’agenda montre la prochaine puis les suivantes, supposées faites à temps', () => {
    const t = T({ date: '2026-12-01', repeat: rep({ unit: 'week', every: 1, from: 'done' }) })
    const list = instancesBetween(t, idx(), '2026-12-01', '2026-12-31')
    expect(list.map((i) => [i.date, !!i.projected])).toEqual([
      ['2026-12-01', false],
      ['2026-12-08', true],
      ['2026-12-15', true],
      ['2026-12-22', true],
      ['2026-12-29', true],
    ])
  })

  it('les fois faites s’affichent au jour où elles l’ont été', () => {
    const o = idx(O('2026-12-01', { status: 'done', doneOn: '2026-12-03' }))
    const list = instancesBetween(frigo, o, '2026-12-01', '2026-12-31')
    expect(list[0]).toMatchObject({ date: '2026-12-03', done: true })
    expect(list[1]).toMatchObject({ date: '2026-12-18', done: false })
  })
})

describe('agenda', () => {
  it('une fois reportée change de jour', () => {
    const t = T({ date: '2026-12-02', repeat: rep({ weekdays: [3] }) })
    const o = idx(O('2026-12-16', { movedTo: '2026-12-19' }))
    const dates = instancesBetween(t, o, '2026-12-14', '2026-12-20').map((i) => i.date)
    expect(dates).toEqual(['2026-12-19'])
    // Reportée dans la période depuis une date d'avant.
    expect(instancesBetween(t, o, '2026-12-17', '2026-12-20').map((i) => i.key)).toEqual(['2026-12-16'])
  })
})
