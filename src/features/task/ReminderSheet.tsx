import { Check } from 'lucide-react'
import { Sheet } from '../../components/Sheet'
import { Button, cx } from '../../components/ui'
import { updateTask } from '../../lib/actions'
import { tap } from '../../lib/feedback'
import { isNative } from '../../lib/native'
import { askReminderAccess, openExactAlarmSettings, useReminderAccess } from '../../lib/notifications'
import { usePrefs } from '../../lib/prefs'
import { describeReminder, reminderChoices, sameReminder } from '../../lib/texts'
import type { Task } from '../../lib/types'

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

export function ReminderSheet({ task, open, onClose }: { task: Task; open: boolean; onClose: () => void }) {
  const prefs = usePrefs()
  const withTime = !!task.time
  const choices = reminderChoices(withTime)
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
      <p className="mb-2 text-[14px] leading-snug text-ink-2">
        {withTime
          ? 'Autant de rappels que tu veux.'
          : 'Sans heure précise, le rappel tombe le matin même ou la veille au soir, aux heures choisies dans les réglages.'}
      </p>
      {choices.map((c) => {
        const on = task.reminders.some((r) => sameReminder(r, c))
        const label = describeReminder(c, prefs)
        return (
          <button
            key={label}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => {
              tap()
              const next = on ? task.reminders.filter((r) => !sameReminder(r, c)) : [...task.reminders, c]
              // Toujours dans l'ordre des choix : du plus proche au plus tôt.
              void updateTask(task, { reminders: choices.filter((x) => next.some((r) => sameReminder(r, x))) })
            }}
            className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 text-left text-[16px] hover:bg-sunken"
          >
            <span
              className={cx(
                'grid size-6 shrink-0 place-items-center rounded-md border-2 transition-colors',
                on ? 'border-accent bg-accent text-accent-ink' : 'border-ink-3',
              )}
              aria-hidden
            >
              {on && <Check size={15} strokeWidth={3} />}
            </span>
            <span className="flex-1">{label}</span>
          </button>
        )
      })}
      <ReminderAccessNote className="mt-4" />
    </Sheet>
  )
}
