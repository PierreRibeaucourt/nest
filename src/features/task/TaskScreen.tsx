import { AnimatePresence, motion } from 'motion/react'
import { Bell, CalendarDays, Check, CircleAlert, Clock, Copy, Ellipsis, Plus, Repeat, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { centerOf, confetti } from '../../components/effects'
import { Sheet, SheetAction } from '../../components/Sheet'
import { Empty, SubHeader } from '../../components/Shell'
import { toast } from '../../components/toast'
import { Button, CheckCircle, Chip, Toggle, UrgentMark, cx, iconProps } from '../../components/ui'
import { completeInstance, deleteTask, duplicateTask, restoreTask, uncompleteInstance, updateTask } from '../../lib/actions'
import { capitalize, dayName, dayNumber, daysBetween, formatTime, longDate, monthName } from '../../lib/dates'
import { done as doneFeedback, tap } from '../../lib/feedback'
import { useData, useToday } from '../../lib/hooks'
import { catColor, catSoft, paletteValues } from '../../lib/palette'
import { usePrefs } from '../../lib/prefs'
import {
  ONCE,
  currentInstance,
  indexOccurrences,
  isFloating,
  makeInstance,
  scheduleDates,
  type Instance,
  type OccIndex,
} from '../../lib/recurrence'
import { goBack, navigate } from '../../lib/router'
import { describeRepeat, describeReminder } from '../../lib/texts'
import type { Occurrence, Task } from '../../lib/types'
import { checkWhenBack } from '../tasks/checks'
import { DateSheet } from './DateSheet'
import { PostponeSheet } from './PostponeSheet'
import { ReminderSheet } from './ReminderSheet'
import { RepeatSheet } from './RepeatSheet'
import { Subtasks } from './Subtasks'
import { TimeSheet } from './TimeSheet'

/** La fois montrée : celle d'où l'on vient (?k=), sinon celle qui est à faire maintenant. */
function pickInstance(task: Task, idx: OccIndex, day: string, k: string | null): Instance | null {
  const occs = idx.get(task.id)
  if (!task.repeat) return makeInstance(task, ONCE, occs?.get(ONCE))
  if (k && k !== ONCE) {
    const occ = occs?.get(k)
    if (occ || isFloating(task.repeat) || scheduleDates(task, k, k).length) return makeInstance(task, k, occ)
  }
  return currentInstance(task, idx, day)
}

/** « Faite 12 fois · la dernière, mercredi dernier ». */
function history(occs: Occurrence[], day: string): string {
  const done = occs.filter((o) => o.status === 'done' && o.doneOn)
  if (!done.length) return 'Pas encore faite'
  const last = done.reduce((a, o) => (o.doneOn! > a ? o.doneOn! : a), '')
  const gap = daysBetween(last, day)
  const when =
    gap === 0
      ? "aujourd'hui"
      : gap === 1
        ? 'hier'
        : gap < 7
          ? `${dayName(last)} dernier`
          : `le ${dayNumber(last) === 1 ? '1er' : dayNumber(last)} ${monthName(last)}`
  return `Faite ${done.length} fois · la dernière, ${when}`
}

function doneText(o: Occurrence | undefined, day: string): string {
  if (!o?.doneOn || o.doneOn === day) return "Faite aujourd'hui"
  if (daysBetween(o.doneOn, day) === 1) return 'Faite hier'
  return `Faite le ${dayNumber(o.doneOn)} ${monthName(o.doneOn)}`
}

function Line({ icon, children, onClick, label }: { icon: ReactNode; children: ReactNode; onClick?: () => void; label?: string }) {
  const cls = 'flex min-h-14 w-full items-center gap-3.5 border-b border-line py-2.5 text-left'
  const inner = (
    <>
      <span className="grid size-6 shrink-0 place-items-center text-ink-2">{icon}</span>
      {children}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

/** Le nom, modifiable sur place, enregistré en quittant le champ. */
function TitleField({ task }: { task: Task }) {
  const [value, setValue] = useState(task.title)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => setValue(task.title), [task.title])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      aria-label="Nom de la tâche"
      enterKeyHint="done"
      onChange={(e) => setValue(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
      onBlur={() => {
        const t = value.trim()
        if (!t) setValue(task.title)
        else if (t !== task.title) void updateTask(task, { title: t })
      }}
      className="-mx-2 min-w-0 flex-1 resize-none rounded-xl bg-transparent px-2 font-display text-[34px] leading-[1.12] font-medium tracking-[-0.02em] outline-none focus:bg-sunken"
    />
  )
}

type SheetId = 'date' | 'time' | 'repeat' | 'reminders' | 'postpone' | 'menu'

export function TaskScreen({ id, query }: { id: string; query: URLSearchParams }) {
  const data = useData()
  const day = useToday()
  const prefs = usePrefs()
  const [sheet, setSheet] = useState<SheetId | null>(null)
  const [leaving, setLeaving] = useState(false)
  const back = () => goBack('taches')
  const close = () => setSheet(null)

  if (!data) return null
  const task = data.tasks.find((t) => t.id === id)
  if (!task) {
    return (
      <div>
        <SubHeader onBack={back} backLabel="Retour" />
        <Empty title="Cette tâche n'existe plus">Elle a peut-être été supprimée.</Empty>
      </div>
    )
  }

  const idx = indexOccurrences(data.occs)
  const inst = pickInstance(task, idx, day, query.get('k'))
  const category = task.categoryId ? data.catById.get(task.categoryId) : undefined
  const color = catColor(category?.color)
  const shownDate = inst?.date ?? task.date
  const occs = data.occs.filter((o) => o.taskId === task.id)

  const markDone = () => {
    if (!inst || leaving) return
    tap()
    setLeaving(true)
    setTimeout(() => {
      checkWhenBack(inst)
      back()
    }, 520)
  }

  const allChecked = (el: HTMLElement) => {
    if (!inst) return
    const [x, y] = centerOf(el)
    setTimeout(() => {
      confetti(paletteValues(category ? [category.color] : []), x, y)
      doneFeedback()
      void completeInstance(inst)
    }, 260)
  }

  const remove = async () => {
    close()
    await deleteTask(task)
    back()
    toast('Tâche supprimée', { label: 'Annuler', run: () => void restoreTask(task, occs) })
  }

  return (
    <div className="pb-[calc(var(--safe-bottom)+110px)]">
      <SubHeader
        onBack={back}
        backLabel="Retour"
        actions={
          <motion.button
            type="button"
            aria-label="Plus d'actions"
            title="Plus d'actions"
            whileTap={{ scale: 0.88 }}
            onClick={() => setSheet('menu')}
            className="grid size-11 place-items-center rounded-full text-ink hover:bg-sunken"
          >
            <Ellipsis size={22} strokeWidth={2} />
          </motion.button>
        }
      />

      <main className="mx-auto max-w-2xl px-6 md:px-8">
        <div className="flex items-start gap-2.5">
          <AnimatePresence initial={false}>
            {task.urgent && (
              <motion.span
                initial={{ scale: 0, width: 0 }}
                animate={{ scale: 1, width: 26 }}
                exit={{ scale: 0, width: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                className="mt-[7px] grid shrink-0 place-items-center"
              >
                <UrgentMark size={26} />
              </motion.span>
            )}
          </AnimatePresence>
          <TitleField key={task.id} task={task} />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {data.categories.map((c) => (
            <Chip
              key={c.id}
              color={catColor(c.color)}
              soft={catSoft(c.color)}
              on={task.categoryId === c.id}
              className="h-[34px] px-[13px]"
              onClick={() => {
                tap()
                void updateTask(task, { categoryId: task.categoryId === c.id ? undefined : c.id })
              }}
            >
              {c.name}
            </Chip>
          ))}
        </div>

        <div className="mt-[18px] border-t border-line">
          <Line icon={<CalendarDays {...iconProps} />} onClick={() => setSheet('date')} label={`Date : ${shownDate ? longDate(shownDate, day) : 'sans date'}`}>
            <span className={cx('flex-1 text-[16px]', !shownDate && 'text-ink-2')}>{shownDate ? longDate(shownDate, day) : 'Sans date'}</span>
          </Line>
          <Line
            icon={<Clock {...iconProps} />}
            onClick={() => setSheet('time')}
            label={`Heure : ${task.time ? formatTime(task.time) : 'dans la journée'}`}
          >
            <span className={cx('flex-1 text-[16px]', !task.time && 'text-ink-2')}>
              {task.time ? `À ${formatTime(task.time)}` : shownDate ? 'Dans la journée' : 'Sans heure'}
            </span>
          </Line>
          <Line icon={<Repeat {...iconProps} />} onClick={() => setSheet('repeat')}>
            <span className="flex-1 text-[16px]">{describeRepeat(task.repeat, task.date ?? day)}</span>
          </Line>
          <Line icon={<Bell {...iconProps} />} onClick={() => setSheet(task.date ? 'reminders' : 'date')} label="Rappels">
            {task.date ? (
              <span className="flex flex-1 flex-wrap gap-1.5">
                {task.reminders.length === 0 && <span className="self-center pr-1 text-[16px] text-ink-2">Aucun rappel</span>}
                {task.reminders.map((r) => {
                  const text = describeReminder(r, prefs)
                  return (
                    <span key={text} className="flex h-8 items-center rounded-full bg-sunken px-3 text-[14px]">
                      {text}
                    </span>
                  )
                })}
                <span aria-hidden className="grid size-8 place-items-center rounded-full border-[1.5px] border-dashed border-ink-3/70 text-ink-2">
                  <Plus size={16} strokeWidth={2} />
                </span>
              </span>
            ) : (
              <span className="flex-1 text-[15px] text-ink-2">Choisis une date pour avoir un rappel</span>
            )}
          </Line>
          <Line icon={<CircleAlert {...iconProps} className={cx(task.urgent && 'text-urgent')} />}>
            <span id="urgent-label" className="flex-1 text-[16px]">
              Urgent
            </span>
            <Toggle
              labelledBy="urgent-label"
              on={!!task.urgent}
              onChange={(on) => {
                tap()
                void updateTask(task, { urgent: on || undefined })
              }}
            />
          </Line>
        </div>

        {inst ? (
          <Subtasks inst={inst} color={color} onAllChecked={allChecked} />
        ) : (
          <p className="mt-7 text-[15px] text-ink-2">Cette tâche n'a plus de prochaine fois.</p>
        )}

        {task.repeat && <p className="mt-6 text-[14px] text-ink-2">{history(occs, day)}</p>}
      </main>

      {inst && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg md:left-60">
          <div className="mx-auto flex max-w-2xl gap-2.5 px-5 pt-3.5 pb-[22px] md:px-8">
            {inst.done || inst.skipped ? (
              <>
                <motion.div
                  key="done"
                  initial={{ scale: 0.6, opacity: 0.4 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 16 }}
                  className="flex h-[54px] flex-1 items-center justify-center gap-2.5 rounded-full text-[17px] font-semibold"
                  style={{ background: inst.done ? catSoft(category?.color) : 'var(--sunken)' }}
                >
                  {inst.done ? <CheckCircle checked size={28} color={color} /> : null}
                  {inst.done ? doneText(inst.occ, day) : 'Passée cette fois'}
                </motion.div>
                <Button size="lg" onClick={() => void uncompleteInstance(inst)}>
                  Annuler
                </Button>
              </>
            ) : (
              <>
                <Button variant="primary" size="lg" className="relative flex-1 overflow-hidden" onClick={markDone}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {leaving ? (
                      <motion.span
                        key="ok"
                        initial={{ scale: 0.3, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 14 }}
                        className="grid size-8 place-items-center rounded-full bg-accent-ink text-accent"
                        aria-label="Fait"
                      >
                        <Check size={20} strokeWidth={3} />
                      </motion.span>
                    ) : (
                      <motion.span key="label" exit={{ opacity: 0, scale: 0.8 }} className="flex items-center gap-2">
                        <Check size={20} strokeWidth={2.4} />
                        C'est fait
                      </motion.span>
                    )}
                  </AnimatePresence>
                </Button>
                <Button size="lg" onClick={() => setSheet('postpone')} disabled={leaving}>
                  Reporter
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <DateSheet task={task} shown={shownDate} open={sheet === 'date'} onClose={close} />
      <TimeSheet task={task} shown={shownDate} open={sheet === 'time'} onClose={close} />
      <RepeatSheet task={task} open={sheet === 'repeat'} onClose={close} />
      <ReminderSheet task={task} open={sheet === 'reminders'} onClose={close} />
      {inst && <PostponeSheet inst={inst} open={sheet === 'postpone'} onClose={close} />}
      <Sheet open={sheet === 'menu'} onClose={close} title={capitalize(task.title)}>
        <SheetAction
          icon={<Copy {...iconProps} />}
          onClick={async () => {
            close()
            const copy = await duplicateTask(task)
            navigate(`tache/${copy.id}`, { replace: true })
            toast('Copie créée')
          }}
        >
          Dupliquer
        </SheetAction>
        <SheetAction icon={<Trash2 {...iconProps} />} tone="danger" onClick={() => void remove()}>
          Supprimer
        </SheetAction>
      </Sheet>
    </div>
  )
}
