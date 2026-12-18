import { AnimatePresence, motion } from 'motion/react'
import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useDock } from '../../lib/hooks'
import { createTask } from '../../lib/actions'
import { addDays, shortDate, thisWeekend, today } from '../../lib/dates'
import { tap } from '../../lib/feedback'
import { cx } from '../../components/ui'

type When = 'today' | 'tomorrow' | 'weekend' | 'none' | 'pick'

/**
 * Le champ « Ajouter une tâche », posé au-dessus des onglets. Au toucher, des pastilles de date
 * apparaissent au-dessus : la tâche est créée dans la catégorie du filtre en cours.
 */
export function AddBar({ categoryId, onAdded }: { categoryId?: string; onAdded?: (id: string) => void }) {
  const [text, setText] = useState('')
  const [focus, setFocus] = useState(false)
  const [when, setWhen] = useState<When>('today')
  const [picked, setPicked] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const dateInput = useRef<HTMLInputElement>(null)
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useDock(66)

  const day = today()
  const dateFor = (w: When): string | undefined =>
    w === 'today' ? day : w === 'tomorrow' ? addDays(day, 1) : w === 'weekend' ? thisWeekend(day) : w === 'pick' ? picked : undefined

  const submit = async () => {
    const title = text.trim()
    if (!title) return
    tap()
    setText('')
    const task = await createTask({ title, categoryId, date: dateFor(when) })
    onAdded?.(task.id)
    input.current?.focus()
  }

  const chips: { id: When; label: string }[] = [
    { id: 'today', label: "Aujourd'hui" },
    { id: 'tomorrow', label: 'Demain' },
    { id: 'weekend', label: 'Ce week-end' },
    { id: 'none', label: 'Sans date' },
    { id: 'pick', label: picked && when === 'pick' ? shortDate(picked) : 'Choisir…' },
  ]

  const open = focus || !!text
  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--bottom)+12px)] z-30 px-4 md:bottom-6 md:left-60">
      <div className="mx-auto max-w-2xl md:px-4">
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.16 }}
              className="scrollbar-none -mx-4 mb-2 flex gap-2 overflow-x-auto px-4"
              onPointerDown={() => clearTimeout(blurTimer.current)}
            >
              {chips.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={when === c.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    tap()
                    if (c.id === 'pick') {
                      const el = dateInput.current
                      if (el?.showPicker) el.showPicker()
                      else el?.focus()
                      return
                    }
                    setWhen(c.id)
                    input.current?.focus()
                  }}
                  className={cx(
                    'h-9 shrink-0 rounded-full px-3.5 text-[14px] font-medium shadow-[0_2px_10px_rgba(43,36,30,0.08)] transition-colors',
                    when === c.id ? 'bg-accent text-accent-ink' : 'bg-surface text-ink-2',
                  )}
                >
                  {c.label}
                </button>
              ))}
              <input
                ref={dateInput}
                type="date"
                tabIndex={-1}
                aria-hidden
                min={day}
                className="pointer-events-none absolute size-0 opacity-0"
                onChange={(e) => {
                  if (!e.target.value) return
                  setPicked(e.target.value)
                  setWhen('pick')
                  input.current?.focus()
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
          className="flex h-[54px] items-center gap-2.5 rounded-full bg-surface pr-2 pl-[22px] shadow-[0_6px_24px_rgba(43,36,30,0.10),0_0_0_1px_var(--line)]"
        >
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => {
              clearTimeout(blurTimer.current)
              setFocus(true)
            }}
            onBlur={() => {
              blurTimer.current = setTimeout(() => setFocus(false), 150)
            }}
            placeholder="Ajouter une tâche"
            aria-label="Ajouter une tâche"
            enterKeyHint="done"
            className="min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-ink-2"
          />
          <motion.button
            type="submit"
            aria-label="Ajouter"
            whileTap={{ scale: 0.86 }}
            onMouseDown={(e) => e.preventDefault()}
            className="grid size-[38px] shrink-0 place-items-center rounded-full bg-accent text-accent-ink"
          >
            <Plus size={20} strokeWidth={2.2} />
          </motion.button>
        </form>
      </div>
    </div>
  )
}
