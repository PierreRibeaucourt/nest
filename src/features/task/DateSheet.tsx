import { MiniCalendar } from '../../components/MiniCalendar'
import { Sheet } from '../../components/Sheet'
import { Button, cx } from '../../components/ui'
import { setTaskTime } from '../../lib/actions'
import { addDays, nextMonday, thisWeekend, today } from '../../lib/dates'
import { tap } from '../../lib/feedback'
import type { Task } from '../../lib/types'

/** Date d'une tâche (l'heure a son volet, TimeSheet). Tout s'applique tout de suite ; « OK » referme. */
export function DateSheet({ task, open, onClose, shown }: { task: Task; open: boolean; onClose: () => void; shown?: string | null }) {
  const day = today()
  const date = shown ?? task.date
  const setDate = (d: string | undefined) => void setTaskTime(task, d, d ? task.time : undefined)
  const quick: { label: string; date?: string }[] = [
    { label: "Aujourd'hui", date: day },
    { label: 'Demain', date: addDays(day, 1) },
    { label: 'Ce week-end', date: thisWeekend(day) },
    { label: 'Lundi prochain', date: nextMonday(day) },
    { label: 'Sans date' },
  ]
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={task.repeat ? 'Prochaine fois' : 'Date'}
      footer={
        <Button variant="primary" size="lg" className="w-full" onClick={onClose}>
          OK
        </Button>
      }
    >
      <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 pb-3">
        {quick.map((q) => {
          const on = q.date ? q.date === date : !date
          return (
            <button
              key={q.label}
              type="button"
              aria-pressed={on}
              onClick={() => {
                tap()
                setDate(q.date)
              }}
              className={cx(
                'h-9 shrink-0 rounded-full px-3.5 text-[14px] font-medium transition-colors',
                on ? 'bg-accent text-accent-ink' : 'bg-sunken text-ink-2',
              )}
            >
              {q.label}
            </button>
          )
        })}
      </div>
      {task.repeat && (
        <p className="mb-2 text-[14px] leading-snug text-ink-2">La répétition repart de ce jour-là.</p>
      )}
      <MiniCalendar key={date ?? 'none'} value={date ?? undefined} onChange={(d) => setDate(d)} />
    </Sheet>
  )
}
