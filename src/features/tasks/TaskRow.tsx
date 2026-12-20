import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { Check, Sunrise } from 'lucide-react'
import { forwardRef, useEffect, useRef, useState } from 'react'
import { CheckCircle, Strike, UrgentMark, cx } from '../../components/ui'
import { postponeInstance } from '../../lib/actions'
import { addDays, formatTime, shortDate, today } from '../../lib/dates'
import { tap } from '../../lib/feedback'
import { catColor } from '../../lib/palette'
import type { Instance } from '../../lib/recurrence'
import { navigate } from '../../lib/router'
import type { Category } from '../../lib/types'
import { toggleInstance } from './checks'

/** Ce qui s'écrit à droite d'une ligne : l'avancement des sous-tâches, sinon la date ou l'heure. */
export function rowMeta(inst: Instance, showDate: boolean): string {
  const subs = inst.task.subtasks
  if (subs.length) {
    const ids = new Set(inst.occ?.checked ?? [])
    return `${subs.filter((s) => ids.has(s.id)).length}/${subs.length}`
  }
  if (showDate && inst.date) return shortDate(inst.date)
  return inst.task.time ? formatTime(inst.task.time) : ''
}

/** La part des sous-tâches cochées cette fois-ci, de 0 à 1 (0 sans sous-tâches). */
export function subtaskProgress(inst: Instance): number {
  const subs = inst.task.subtasks
  if (!subs.length) return 0
  const ids = new Set(inst.occ?.checked ?? [])
  return subs.filter((s) => ids.has(s.id)).length / subs.length
}

/** La part affichée la dernière fois pour chaque ligne : au retour du détail, le rond se remplit sous les yeux. */
const shownProgress = new Map<string, number>()

const SWIPE = 84

/**
 * Une tâche dans une liste : le rond à cocher, le « ! » si urgente, le nom, et à droite l'heure
 * ou l'avancement. Glisser vers la droite la coche, vers la gauche la remet à demain.
 */
export const TaskRow = forwardRef<HTMLDivElement, {
  inst: Instance
  category?: Category
  meta: string
  onToggle?: (inst: Instance) => void
  swipe?: boolean
}>(function TaskRow({ inst, category, meta, onToggle, swipe = true }, ref) {
  const { task } = inst
  const color = catColor(category?.color)
  const resolved = inst.done || inst.skipped
  const progress = subtaskProgress(inst)
  const progressKey = `${task.id}|${inst.key}`
  const [from] = useState(() => shownProgress.get(progressKey))
  useEffect(() => {
    shownProgress.set(progressKey, resolved ? 0 : progress)
  }, [progressKey, progress, resolved])
  const x = useMotionValue(0)
  const dragged = useRef(false)
  const armed = useRef(false)
  const doneOpacity = useTransform(x, [0, SWIPE], [0, 1])
  const laterOpacity = useTransform(x, [-SWIPE, 0], [1, 0])
  const canSwipe = swipe && !resolved

  const toggle = () => {
    onToggle?.(inst)
    void toggleInstance(inst)
  }
  const open = () => navigate(`tache/${task.id}${inst.key ? `?k=${inst.key}` : ''}`)

  return (
    <motion.div
      ref={ref}
      layout="position"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.22 } }}
      transition={{ type: 'spring', stiffness: 520, damping: 42 }}
      className="relative overflow-hidden"
    >
      {canSwipe && (
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-between rounded-2xl">
          <motion.span style={{ opacity: doneOpacity, color }} className="flex items-center gap-2 pl-1 text-[15px] font-semibold">
            <Check size={20} strokeWidth={2.4} />
            Fait
          </motion.span>
          <motion.span style={{ opacity: laterOpacity }} className="flex items-center gap-2 pr-1 text-[15px] font-semibold text-ink-2">
            Demain
            <Sunrise size={20} strokeWidth={2} />
          </motion.span>
        </div>
      )}
      <motion.div
        style={{ x }}
        drag={canSwipe ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.55}
        dragSnapToOrigin
        onDragStart={() => {
          dragged.current = true
        }}
        onDrag={(_, info) => {
          // Une petite vibration au moment où le geste devient décisif.
          const over = Math.abs(info.offset.x) > SWIPE
          if (over !== armed.current) {
            armed.current = over
            if (over) tap()
          }
        }}
        onDragEnd={(_, info) => {
          setTimeout(() => (dragged.current = false), 50)
          armed.current = false
          if (info.offset.x > SWIPE) toggle()
          else if (info.offset.x < -SWIPE) {
            void postponeInstance(inst, addDays(today(), 1))
          }
          void animate(x, 0, { type: 'spring', stiffness: 500, damping: 40 })
        }}
        onClickCapture={(e) => {
          if (dragged.current) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
        className="relative flex min-h-[52px] items-center gap-3.5 bg-bg"
      >
        <button
          type="button"
          onClick={toggle}
          aria-label={resolved ? `Décocher ${task.title}` : `Cocher ${task.title}`}
          aria-pressed={inst.done}
          className="-m-2 grid shrink-0 place-items-center p-2 active:scale-90 transition-transform"
        >
          <CheckCircle checked={inst.done} color={inst.skipped ? 'var(--ink-3)' : color} progress={resolved ? 0 : progress} from={from} />
        </button>
        <button
          type="button"
          onClick={open}
          className={cx('flex min-w-0 flex-1 items-center gap-[7px] py-[13px] text-left', resolved ? 'text-ink-2' : 'text-ink')}
        >
          {task.urgent && !resolved && <UrgentMark />}
          <span className="min-w-0 truncate text-[17px] leading-[1.3]">
            <Strike on={resolved}>{task.title}</Strike>
          </span>
          {meta && <span className="ml-auto shrink-0 pl-2 text-[14px] text-ink-2 tabular-nums">{meta}</span>}
        </button>
      </motion.div>
      {inst.skipped && <span className="sr-only">Passée cette fois</span>}
    </motion.div>
  )
})
