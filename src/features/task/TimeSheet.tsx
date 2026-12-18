import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { TimeWheel } from '../../components/TimeWheel'
import { Button, Overline, cx } from '../../components/ui'
import { setTaskTime } from '../../lib/actions'
import { formatTime, inMinutes, today } from '../../lib/dates'
import { tap } from '../../lib/feedback'
import type { Task } from '../../lib/types'

const MOMENTS = [
  { label: 'Matin', time: '09:00' },
  { label: 'Midi', time: '12:00' },
  { label: 'Après-midi', time: '14:00' },
  { label: 'Fin de journée', time: '18:00' },
  { label: 'Soir', time: '20:00' },
]

/** Dans 30 min, 1 h, 2 h : pour la machine qui tourne ou le plat au four. */
const SOON = [30, 60, 120]
const soonLabel = (min: number) => (min < 60 ? `Dans ${min} min` : `Dans ${min / 60} h`)

/**
 * L'heure d'une tâche : des raccourcis, puis les roues pour une heure au choix.
 * Tout s'applique tout de suite ; « OK » referme.
 */
export function TimeSheet({ task, open, onClose, shown }: { task: Task; open: boolean; onClose: () => void; shown?: string | null }) {
  const day = today()
  const date = shown ?? task.date
  // « Dans 1 h » n'a de sens que pour une tâche d'aujourd'hui (ou sans date), et pas pour une série.
  const soon = !task.repeat && (!date || date === day)
  // Sans heure, la roue garde la dernière choisie, grisée.
  const [last, setLast] = useState(task.time ?? '09:00')
  useEffect(() => {
    if (task.time) setLast(task.time)
  }, [task.time])

  // Une heure garde la date de la tâche (aujourd'hui si elle n'en a pas) ; « Dans la journée » n'y touche pas.
  const setTime = (time: string | undefined, on?: string) => {
    tap()
    void setTaskTime(task, time ? (on ?? task.date ?? day) : task.date, time)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Heure"
      footer={
        <Button variant="primary" size="lg" className="w-full" onClick={onClose}>
          OK
        </Button>
      }
    >
      {!task.date && <p className="mb-3 text-[14px] leading-snug text-ink-2">Avec une heure, la tâche passe à aujourd'hui.</p>}
      {soon && (
        <div className="mb-2 grid grid-cols-3 gap-2">
          {SOON.map((min) => (
            <Tile
              key={min}
              label={soonLabel(min)}
              detail={formatTime(inMinutes(min).time)}
              onClick={() => {
                const at = inMinutes(min)
                setTime(at.time, at.date)
              }}
            />
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Tile label="Sans heure" detail="Dans la journée" on={!task.time} onClick={() => setTime(undefined)} />
        {MOMENTS.map((m) => (
          <Tile key={m.time} label={m.label} detail={formatTime(m.time)} on={task.time === m.time} onClick={() => setTime(m.time)} />
        ))}
      </div>

      <Overline as="h2" className="mt-6 mb-1 text-center">
        Ou l'heure de ton choix
      </Overline>
      <TimeWheel value={task.time ?? last} dimmed={!task.time} onChange={(t) => setTime(t)} />
      {!task.time && <p className="mt-1 text-center text-[14px] text-ink-2">Fais tourner les roues pour choisir une heure.</p>}
    </Sheet>
  )
}

function Tile({ label, detail, on, onClick }: { label: string; detail: string; on?: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'flex h-[58px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 leading-tight transition-colors',
        on ? 'bg-accent text-accent-ink' : 'bg-sunken text-ink',
      )}
    >
      <span className="text-[14px] font-semibold">{label}</span>
      <span className={cx('text-[13px] tabular-nums', on ? 'opacity-80' : 'text-ink-2')}>{detail}</span>
    </motion.button>
  )
}
