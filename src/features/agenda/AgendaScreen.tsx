import { AnimatePresence, motion } from 'motion/react'
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Header } from '../../components/Shell'
import { IconButton, cx, useWide } from '../../components/ui'
import { createTask } from '../../lib/actions'
import { addMonths, capitalize, dayNumber, longDate, monthName, monthOf, weekStartOf } from '../../lib/dates'
import { tap } from '../../lib/feedback'
import { useData, useToday, type Data } from '../../lib/hooks'
import { catColor } from '../../lib/palette'
import { compareInstances, instancesByDay, monthGrid } from '../../lib/plan'
import type { Instance } from '../../lib/recurrence'
import { navigate } from '../../lib/router'
import { tasksCount } from '../../lib/texts'
import { asPending, useCheckWhenBack, useHeld } from '../tasks/checks'
import { TaskRow, rowMeta } from '../tasks/TaskRow'

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/* Le jour choisi et le mois affiché survivent à un passage par le détail d'une tâche. */
let remembered: { day: string; month: string } | null = null

/** Les marques d'un jour : urgentes d'abord, puis à faire, puis faites. */
function marks(list: Instance[]) {
  const rank = (i: Instance) => (i.done || i.skipped ? 2 : i.task.urgent ? 0 : 1)
  return [...list].sort((a, b) => rank(a) - rank(b))
}

function Dots({ list, data }: { list: Instance[]; data: Data }) {
  const sorted = marks(list)
  const shown = sorted.length > 4 ? sorted.slice(0, 3) : sorted
  return (
    <span className="flex h-[9px] items-center gap-[3px]" aria-hidden>
      {shown.map((i) => {
        const color = catColor(data.catById.get(i.task.categoryId ?? '')?.color)
        const resolved = i.done || i.skipped
        if (i.task.urgent && !resolved) {
          return (
            <span key={i.id} className="w-[7px] text-center text-[13px] leading-[9px] font-extrabold" style={{ color }}>
              !
            </span>
          )
        }
        return (
          <motion.span
            key={i.id}
            className="size-[7px] rounded-full border-[1.6px]"
            initial={false}
            animate={{ backgroundColor: resolved ? color : 'rgba(0,0,0,0)', scale: resolved ? [1, 1.5, 1] : 1 }}
            transition={{ duration: 0.35 }}
            style={{ borderColor: color }}
          />
        )
      })}
      {sorted.length > 4 && <span className="text-[10px] leading-[9px] font-semibold text-ink-2">+{sorted.length - 3}</span>}
    </span>
  )
}

/** Sur ordinateur, les cases sont assez grandes pour écrire les noms. */
function Names({ list, data }: { list: Instance[]; data: Data }) {
  const sorted = marks(list)
  const shown = sorted.length > 4 ? sorted.slice(0, 3) : sorted
  return (
    <span className="flex w-full min-w-0 flex-col gap-0.5 px-1.5">
      {shown.map((i) => {
        const color = catColor(data.catById.get(i.task.categoryId ?? '')?.color)
        const resolved = i.done || i.skipped
        return (
          <span key={i.id} className={cx('flex min-w-0 items-center gap-1.5 text-left text-[12px] leading-[16px]', resolved && 'text-ink-2 line-through')}>
            {i.task.urgent && !resolved ? (
              <span className="w-2 shrink-0 text-center font-extrabold" style={{ color }}>
                !
              </span>
            ) : (
              <span className="size-2 shrink-0 rounded-full border-[1.5px]" style={{ borderColor: color, background: resolved ? color : undefined }} />
            )}
            <span className="truncate">{i.task.title}</span>
          </span>
        )
      })}
      {sorted.length > 4 && <span className="pl-3.5 text-left text-[12px] font-semibold text-ink-2">+{sorted.length - 3}</span>}
    </span>
  )
}

function AddHere({ day }: { day: string }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-1 flex min-h-12 items-center gap-3.5 text-[16px] font-medium text-accent">
        <span className="grid size-7 place-items-center">
          <Plus size={21} strokeWidth={2} />
        </span>
        Ajouter une tâche ce jour-là
      </button>
    )
  }
  return (
    <form
      className="mt-1 flex min-h-12 items-center gap-3.5"
      onSubmit={(e) => {
        e.preventDefault()
        const t = text.trim()
        if (!t) return
        tap()
        setText('')
        void createTask({ title: t, date: day })
      }}
    >
      <span className="grid size-7 place-items-center text-ink-3">
        <Plus size={21} strokeWidth={2} />
      </span>
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text.trim()) {
            void createTask({ title: text.trim(), date: day })
            setText('')
          }
          setOpen(false)
        }}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        placeholder="Nom de la tâche"
        aria-label="Nouvelle tâche ce jour-là"
        enterKeyHint="done"
        className="min-w-0 flex-1 rounded-xl bg-sunken px-3 py-2.5 text-[16px] outline-none placeholder:text-ink-2 focus:ring-2 focus:ring-accent/40"
      />
    </form>
  )
}

export function AgendaScreen() {
  const data = useData()
  const today = useToday()
  const wide = useWide()
  const [selected, setSelected] = useState(remembered?.day ?? today)
  const [month, setMonth] = useState(remembered?.month ?? monthOf(today))
  const [dir, setDir] = useState(0)
  const { held, hold } = useHeld()
  useCheckWhenBack()
  remembered = { day: selected, month }

  const grid = useMemo(() => monthGrid(month), [month])
  const byDay = useMemo(
    () => (data ? instancesByDay(data.tasks, data.occs, grid[0], grid.at(-1)!, today) : new Map<string, Instance[]>()),
    [data, grid, today],
  )
  const dayList = useMemo(() => {
    const view = asPending(held)
    return [...(byDay.get(selected) ?? (data ? instancesByDay(data.tasks, data.occs, selected, selected, today).get(selected) : undefined) ?? [])].sort((a, b) =>
      compareInstances(view(a), view(b)),
    )
  }, [byDay, selected, held, data, today])

  if (!data) return null

  const go = (n: number) => {
    tap()
    setDir(n)
    setMonth(monthOf(addMonths(`${month}-01`, n)))
  }
  const first = `${month}-01`
  const isCurrentMonth = month === monthOf(today)
  const weekStart = weekStartOf(selected)

  return (
    <div className="pb-[calc(var(--bottom)+32px)]">
      <Header
        title="Agenda"
        wide
        actions={
          <AnimatePresence>
            {(!isCurrentMonth || selected !== today) && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={() => {
                  tap()
                  setDir(today < first ? -1 : 1)
                  setMonth(monthOf(today))
                  setSelected(today)
                }}
                className="mr-1 h-9 rounded-full bg-accent-soft px-3.5 text-[14px] font-semibold text-accent"
              >
                Aujourd'hui
              </motion.button>
            )}
          </AnimatePresence>
        }
      />
      <main className="mx-auto max-w-5xl px-5 md:px-8">
        <div className="-mx-2.5 mt-2 mb-1.5 flex items-center gap-1">
          <IconButton label="Mois précédent" onClick={() => go(-1)}>
            <ChevronLeft size={22} strokeWidth={2} />
          </IconButton>
          <span className="flex-1 text-center text-[17px] font-semibold md:flex-none md:px-3">
            {capitalize(monthName(first))} {month.slice(0, 4)}
          </span>
          <IconButton label="Mois suivant" onClick={() => go(1)}>
            <ChevronRight size={22} strokeWidth={2} />
          </IconButton>
        </div>

        <div className="grid grid-cols-7 pb-1.5 text-center text-[12px] font-semibold text-ink-2" aria-hidden>
          {LETTERS.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>

        <div className="overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={month}
              custom={dir}
              variants={{
                enter: (d: number) => ({ x: d * 60, opacity: 0 }),
                center: { x: 0, opacity: 1 },
                exit: (d: number) => ({ x: d * -60, opacity: 0 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: 'spring', stiffness: 420, damping: 40 }}
              drag="x"
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.25}
              onDragEnd={(_, info) => {
                if (info.offset.x > 60) go(-1)
                else if (info.offset.x < -60) go(1)
              }}
              className={cx('grid touch-pan-y grid-cols-7 gap-y-0.5', wide && 'gap-px overflow-hidden rounded-2xl border border-line bg-line')}
            >
              {grid.map((d) => {
                const out = monthOf(d) !== month
                const list = byDay.get(d) ?? []
                const on = d === selected
                const allDone = list.length > 0 && list.every((i) => i.done || i.skipped)
                const label = `${longDate(d, today)}, ${tasksCount(list.length).toLocaleLowerCase('fr')}`
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={out && !wide}
                    aria-label={label}
                    aria-pressed={on}
                    onClick={() => {
                      tap()
                      setSelected(d)
                      if (out) {
                        setDir(d < first ? -1 : 1)
                        setMonth(monthOf(d))
                      }
                    }}
                    className={cx(
                      'flex flex-col items-center gap-[5px] pt-1 disabled:pointer-events-none',
                      wide ? 'h-[120px] bg-bg pt-2 hover:bg-surface' : 'h-[58px]',
                      out && (wide ? 'opacity-45' : 'invisible'),
                      wide && on && 'bg-surface',
                    )}
                  >
                    <span
                      className={cx(
                        'grid size-8 place-items-center rounded-full text-[15px] tabular-nums transition-colors',
                        on
                          ? 'bg-accent font-semibold text-accent-ink'
                          : d === today
                            ? 'font-bold text-accent ring-[1.5px] ring-accent'
                            : allDone
                              ? 'bg-accent-soft font-medium'
                              : '',
                      )}
                    >
                      {dayNumber(d)}
                    </span>
                    {wide ? <Names list={list} data={data} /> : <Dots list={list} data={data} />}
                  </button>
                )
              })}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-3.5 h-px bg-line" />

        <section className="mx-auto max-w-2xl pt-[18px]">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-[23px] font-medium">{longDate(selected, today)}</h2>
            <span className="text-[14px] text-ink-2">{dayList.length ? tasksCount(dayList.length) : ''}</span>
          </div>
          {dayList.length === 0 && <p className="mt-3.5 text-[15px] text-ink-2">Rien de prévu ce jour-là.</p>}
          <div className="mt-1.5">
            <AnimatePresence initial={false}>
              {dayList.map((inst) => (
                <TaskRow
                  key={inst.id}
                  inst={inst}
                  category={data.catById.get(inst.task.categoryId ?? '')}
                  meta={rowMeta(inst, false)}
                  swipe={!inst.projected}
                  onToggle={(i) => !i.done && hold(i.id)}
                />
              ))}
            </AnimatePresence>
          </div>
          <AddHere key={selected} day={selected} />
          {weekStart <= weekStartOf(today) && (
            <button
              type="button"
              onClick={() => navigate(`bilan/${weekStart}`)}
              className="mt-4 flex min-h-12 items-center gap-3.5 text-[15px] text-ink-2 hover:text-ink"
            >
              <span className="grid size-7 place-items-center">
                <ChartNoAxesColumn size={20} strokeWidth={1.75} />
              </span>
              {weekStart === weekStartOf(today) ? 'Le bilan de cette semaine' : 'Le bilan de cette semaine-là'}
            </button>
          )}
        </section>
      </main>
    </div>
  )
}
