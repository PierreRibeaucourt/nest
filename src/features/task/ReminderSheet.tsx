import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { HOURS, MINUTES, ROW, VISIBLE, Wheel, WheelBand, pad } from '../../components/TimeWheel'
import { Button, Overline, Tile, cx } from '../../components/ui'
import { updateTask } from '../../lib/actions'
import { formatTime } from '../../lib/dates'
import { done as doneFeedback, tap } from '../../lib/feedback'
import { isNative } from '../../lib/native'
import { askReminderAccess, openExactAlarmSettings, useReminderAccess } from '../../lib/notifications'
import { usePrefs } from '../../lib/prefs'
import {
  clockBefore,
  describeReminder,
  reminderAt,
  reminderChoices,
  reminderDay,
  reminderKey,
  sameReminder,
  sortReminders,
  type ReminderHours,
} from '../../lib/texts'
import type { Reminder, Task } from '../../lib/types'

/** Ce qui empêcherait les rappels de sonner, et le bouton pour y remédier. */
export function ReminderAccessNote({ className }: { className?: string }) {
  const state = useReminderAccess()
  if (!isNative) {
    return <p className={cx('text-[14px] leading-snug text-ink-2', className)}>Les rappels sonnent sur le téléphone, pas sur l'ordinateur.</p>
  }
  if (!state) return null
  if (state.access !== 'granted') {
    return (
      <div className={cx('rounded-2xl bg-sunken p-4', className)}>
        <p className="text-[15px] leading-snug">Nest n'a pas encore le droit d'envoyer des notifications : les rappels ne sonneront pas.</p>
        <Button variant="primary" className="mt-3" onClick={() => void askReminderAccess()}>
          Autoriser les rappels
        </Button>
      </div>
    )
  }
  if (!state.exact) {
    return (
      <div className={cx('rounded-2xl bg-sunken p-4', className)}>
        <p className="text-[15px] leading-snug">Pour que les rappels tombent à la minute près, autorise « Alarmes et rappels » pour Nest.</p>
        <Button variant="primary" className="mt-3" onClick={() => void openExactAlarmSettings()}>
          Ouvrir le réglage
        </Button>
      </div>
    )
  }
  return null
}

/** Les jours proposés par la roue : le jour même, la veille… une semaine avant. */
const DAYS = [0, -1, -2, -3, -7]
const dayLabel = (d: number) => (d === -7 ? '1 semaine avant' : reminderDay(d))

/** Intitulé court d'un raccourci, et son heure. */
function shortcut(r: Reminder, time: string | undefined, hours: ReminderHours): { label: string; detail: string } {
  if ('day' in r) {
    const label = r.day === 0 ? 'Le matin même' : reminderDay(r.day)
    return { label, detail: formatTime(reminderAt(r, hours)) }
  }
  if (r.before === 0) return { label: "À l'heure", detail: time ? formatTime(time) : '' }
  if (r.before === 1440) return { label: 'La veille', detail: 'même heure' }
  const label = r.before < 60 ? `${r.before} min avant` : `${r.before / 60} h avant`
  return { label, detail: time ? clockBefore(time, r.before) : '' }
}

/** Un moment par défaut pour les roues : 3 h avant l'heure de la tâche, sinon la veille à 18 h. */
function firstPick(task: Task): { day: number; at: string } {
  if (!task.time) return { day: -1, at: '18:00' }
  const [h, m] = task.time.split(':').map(Number)
  const t = h * 60 + m - 180
  if (t < 0) return { day: -1, at: '18:00' }
  return { day: 0, at: `${pad(Math.floor(t / 60))}:${pad(Math.floor((t % 60) / 5) * 5)}` }
}

/**
 * Les rappels d'une tâche : ceux qui sont prévus, des raccourcis, et des roues pour un moment
 * au choix (le jour, puis l'heure). Tout s'applique tout de suite ; « OK » referme.
 */
export function ReminderSheet({ task, open, onClose }: { task: Task; open: boolean; onClose: () => void }) {
  const prefs = usePrefs()
  const choices = reminderChoices(!!task.time)
  const [pick, setPick] = useState(() => firstPick(task))
  const [h, m] = pick.at.split(':').map(Number)

  const key = (r: Reminder) => reminderKey(r, task.time, prefs)
  const has = (r: Reminder) => task.reminders.some((x) => key(x) === key(r))
  const save = (list: Reminder[]) => void updateTask(task, { reminders: sortReminders(list, task.time, prefs) })
  const toggle = (r: Reminder) => {
    tap()
    save(has(r) ? task.reminders.filter((x) => key(x) !== key(r)) : [...task.reminders, r])
  }
  const remove = (r: Reminder) => {
    tap()
    save(task.reminders.filter((x) => !sameReminder(x, r)))
  }
  const picked: Reminder = { day: pick.day, at: pick.at }
  const already = has(picked)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Rappels"
      footer={
        <Button variant="primary" size="lg" className="w-full" onClick={onClose}>
          OK
        </Button>
      }
    >
      <ul aria-label="Rappels prévus" className="mb-4 flex min-h-9 flex-wrap gap-1.5">
        <AnimatePresence initial={false} mode="popLayout">
          {task.reminders.length === 0 ? (
            <motion.li key="aucun" layout className="self-center text-[15px] text-ink-2" exit={{ opacity: 0 }}>
              Aucun rappel pour l'instant.
            </motion.li>
          ) : (
            task.reminders.map((r) => {
              const text = describeReminder(r, prefs)
              return (
                <motion.li
                  key={text}
                  layout
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                  className="flex h-9 items-center gap-0.5 rounded-full bg-accent-soft pr-1 pl-3.5 text-[14px] font-medium"
                >
                  {text}
                  <button
                    type="button"
                    aria-label={`Retirer le rappel ${text}`}
                    onClick={() => remove(r)}
                    className="grid size-7 place-items-center rounded-full text-ink-2 hover:bg-black/5"
                  >
                    <X size={15} strokeWidth={2} />
                  </button>
                </motion.li>
              )
            })
          )}
        </AnimatePresence>
      </ul>

      <div className="grid grid-cols-3 gap-2">
        {choices.map((c) => {
          const { label, detail } = shortcut(c, task.time, prefs)
          return <Tile key={label} label={label} detail={detail} on={has(c)} onClick={() => toggle(c)} />
        })}
      </div>

      <Overline as="h2" className="mt-6 mb-1 text-center">
        Ou le moment de ton choix
      </Overline>
      <div className="relative flex justify-center gap-1" style={{ height: ROW * VISIBLE }}>
        <WheelBand className="inset-x-0" />
        <Wheel
          label="Jour du rappel"
          values={DAYS}
          value={pick.day}
          format={dayLabel}
          className="w-[138px] text-[16px]"
          onPick={(day) => setPick((p) => ({ ...p, day }))}
        />
        <Wheel label="Heure du rappel" values={HOURS} value={h} onPick={(v) => setPick((p) => ({ ...p, at: `${pad(v)}:${p.at.slice(3)}` }))} />
        <span aria-hidden className="relative grid w-3 place-items-center pb-1 text-[24px] font-semibold text-ink">
          :
        </span>
        <Wheel
          label="Minutes du rappel"
          values={MINUTES.includes(m) ? MINUTES : [...MINUTES, m].sort((a, b) => a - b)}
          value={m}
          onPick={(v) => setPick((p) => ({ ...p, at: `${p.at.slice(0, 3)}${pad(v)}` }))}
        />
      </div>
      <Button
        className="mt-3 w-full"
        disabled={already}
        onClick={() => {
          doneFeedback()
          save([...task.reminders, picked])
        }}
      >
        {already ? 'Déjà prévu' : `Ajouter « ${describeReminder(picked, prefs)} »`}
      </Button>

      <ReminderAccessNote className="mt-4" />
    </Sheet>
  )
}
