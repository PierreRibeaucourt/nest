import { LocalNotifications, type ActionPerformed } from '@capacitor/local-notifications'
import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { completeInstance } from './actions'
import { isAwake, onAwakeChange } from './awake'
import { db, live } from './db'
import { isNative } from './native'
import { getPrefs, onPrefsChange } from './prefs'
import { navigate } from './router'
import { planNotifications, stableId } from './schedule'

/**
 * Les rappels, programmés dans le téléphone : ils sonnent sans réseau, app fermée, après un
 * redémarrage. À chaque changement (tâches, fois faites, réglages) et à chaque ouverture, on
 * recalcule les 30 prochains jours et on reprogramme.
 */

const CHANNEL = 'rappels'
const ACTIONS = 'tache'

export type ReminderAccess = 'granted' | 'denied' | 'prompt' | 'unavailable'

export async function reminderAccess(): Promise<ReminderAccess> {
  if (!isNative) return 'unavailable'
  const p = await LocalNotifications.checkPermissions()
  return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt'
}

/** Demande les notifications ; renvoie l'état obtenu. */
export async function askReminderAccess(): Promise<ReminderAccess> {
  if (!isNative) return 'unavailable'
  const p = await LocalNotifications.requestPermissions()
  void reschedule()
  return p.display === 'granted' ? 'granted' : 'denied'
}

/** Les alarmes exactes (« Alarmes et rappels ») : sans elles, Android peut retarder un rappel. */
export async function exactAlarms(): Promise<boolean> {
  if (!isNative) return true
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'
  } catch {
    return true
  }
}

export async function openExactAlarmSettings() {
  if (!isNative) return
  await LocalNotifications.changeExactNotificationSetting().catch(() => {})
  void reschedule()
}

/** État des autorisations, relu à chaque retour dans l'app (l'utilisateur a pu passer par les réglages). */
export function useReminderAccess() {
  const [state, setState] = useState<{ access: ReminderAccess; exact: boolean } | null>(null)
  useEffect(() => {
    if (!isNative) {
      setState({ access: 'unavailable', exact: true })
      return
    }
    const read = async () => setState({ access: await reminderAccess(), exact: await exactAlarms() })
    void read()
    return onAwakeChange(() => {
      if (isAwake()) void read()
    })
  }, [])
  return state
}

let busy: Promise<void> | null = null
let again = false

/** Reprogramme tout. Plusieurs demandes rapprochées n'en font qu'une. */
export async function reschedule(): Promise<void> {
  if (!isNative) return
  if (busy) {
    again = true
    return busy
  }
  busy = (async () => {
    try {
      if ((await reminderAccess()) !== 'granted') return
      const exact = await exactAlarms()
      const prefs = getPrefs()
      const plan = planNotifications(await live.tasks(), await live.occurrences(), new Date(), {
        morning: prefs.morning,
        evening: prefs.evening,
        review: prefs.reviewOn ? { weekday: prefs.reviewDay, time: prefs.reviewTime } : null,
      })
      const pending = await LocalNotifications.getPending()
      const keep = new Set(plan.map((p) => p.id))
      // Les « Dans 1 h » et le rappel d'essai ne font pas partie du calcul : on les laisse.
      const stale = pending.notifications.filter((n) => !keep.has(n.id) && !(n.extra as { keep?: boolean } | undefined)?.keep)
      if (stale.length) await LocalNotifications.cancel({ notifications: stale.map((n) => ({ id: n.id })) })
      for (let i = 0; i < plan.length; i += 100) {
        await LocalNotifications.schedule({
          notifications: plan.slice(i, i + 100).map((p) => ({
            id: p.id,
            title: p.title,
            body: p.body,
            schedule: { at: p.at, allowWhileIdle: true },
            channelId: CHANNEL,
            actionTypeId: p.kind === 'task' ? ACTIONS : undefined,
            extra: { kind: p.kind, taskId: p.taskId, key: p.key },
            autoCancel: true,
            isExactNotification: exact,
          })),
        })
      }
    } catch (e) {
      console.warn('Rappels', e)
    }
  })().finally(() => {
    busy = null
    if (again) {
      again = false
      void reschedule()
    }
  })
  return busy
}

async function onAction(a: ActionPerformed) {
  const extra = (a.notification.extra ?? {}) as { kind?: string; taskId?: string; key?: string }
  if (extra.kind === 'review') return navigate('bilan')
  if (extra.kind !== 'task' || !extra.taskId || !extra.key) return
  const task = await db.tasks.get(extra.taskId)
  if (!task || task.deleted) return
  if (a.actionId === 'done') {
    await completeInstance({ task, key: extra.key })
    return
  }
  if (a.actionId === 'later') {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: stableId(`later|${extra.taskId}|${extra.key}|${Date.now()}`),
          title: a.notification.title,
          body: a.notification.body,
          schedule: { at: new Date(Date.now() + 3600_000), allowWhileIdle: true },
          channelId: CHANNEL,
          actionTypeId: ACTIONS,
          extra: { ...extra, keep: true },
          autoCancel: true,
          isExactNotification: await exactAlarms(),
        },
      ],
    })
    return
  }
  // Toucher la notification : on ouvre la tâche.
  navigate(`tache/${extra.taskId}`)
}

let started = false

/** Au lancement de l'app Android : canal, boutons, écoute des changements. */
export async function initNotifications() {
  if (!isNative || started) return
  started = true
  await LocalNotifications.createChannel({
    id: CHANNEL,
    name: 'Rappels',
    description: 'Les rappels des tâches et le bilan de la semaine',
    importance: 5,
    visibility: 1,
    vibration: true,
  }).catch(() => {})
  await LocalNotifications.registerActionTypes({
    types: [
      {
        id: ACTIONS,
        actions: [
          { id: 'done', title: 'Fait' },
          { id: 'later', title: 'Dans 1 h' },
        ],
      },
    ],
  })
  await LocalNotifications.addListener('localNotificationActionPerformed', (a) => void onAction(a))

  let timer: ReturnType<typeof setTimeout> | undefined
  const soon = () => {
    clearTimeout(timer)
    timer = setTimeout(() => void reschedule(), 1500)
  }
  // Tâches et fois faites : la moindre écriture relance le calcul.
  liveQuery(() => Promise.all([db.tasks.toArray(), db.occurrences.toArray()])).subscribe({ next: soon, error: () => {} })
  onPrefsChange(soon)
  onAwakeChange(() => {
    if (isAwake()) soon()
  })
  soon()
}

/** Un rappel d'essai dans 5 secondes, pour vérifier que tout sonne. */
export async function testReminder(): Promise<boolean> {
  if (!isNative) return false
  if ((await reminderAccess()) !== 'granted' && (await askReminderAccess()) !== 'granted') return false
  await LocalNotifications.schedule({
    notifications: [
      {
        id: 2,
        title: 'Rappel d’essai',
        body: 'Les rappels de Nest fonctionnent.',
        schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
        channelId: CHANNEL,
        extra: { keep: true },
        autoCancel: true,
        isExactNotification: await exactAlarms(),
      },
    ],
  })
  return true
}
