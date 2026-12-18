import { AnimatePresence, motion } from 'motion/react'
import { Pencil } from 'lucide-react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { confetti } from '../../components/effects'
import { Empty, Header } from '../../components/Shell'
import { Chip, Overline, Ring, RollingNumber, cx } from '../../components/ui'
import { longDate } from '../../lib/dates'
import { cheer } from '../../lib/feedback'
import { useData, useToday } from '../../lib/hooks'
import { catColor, catSoft, paletteValues } from '../../lib/palette'
import { buildTaskList, compareInstances, type Group } from '../../lib/plan'
import { occId, type Instance } from '../../lib/recurrence'
import { navigate } from '../../lib/router'
import { setPref, usePrefs } from '../../lib/prefs'
import type { ColorKey } from '../../lib/types'
import { AddBar } from './AddBar'
import { asPending, useCheckWhenBack, useHeld } from './checks'
import { DayParty } from './Party'
import { TaskRow, rowMeta } from './TaskRow'

const PARTY_KEY = 'nest:fete'

/** La fête n'a lieu qu'une fois par jour, sauf si de nouvelles tâches sont venues s'ajouter. */
function partyDue(day: string, total: number): boolean {
  try {
    const last = JSON.parse(localStorage.getItem(PARTY_KEY) ?? 'null') as { day: string; total: number } | null
    return !last || last.day !== day || total > last.total
  } catch {
    return true
  }
}

export function TasksScreen() {
  const data = useData()
  const day = useToday()
  const prefs = usePrefs()
  const filter = data && prefs.filter && data.catById.has(prefs.filter) ? prefs.filter : undefined

  const full = useMemo(() => (data ? buildTaskList(data.tasks, data.occs, day) : undefined), [data, day])
  const list = useMemo(
    () => (data && filter ? buildTaskList(data.tasks, data.occs, day, filter) : full),
    [data, day, filter, full],
  )

  const { held, hold } = useHeld()
  const acted = useRef(false)
  const ringRef = useRef<HTMLDivElement>(null)
  const [party, setParty] = useState<{ count: number; seed: number } | null>(null)

  const onToggle = useCallback(
    (inst: Pick<Instance, 'task' | 'key'> & { done?: boolean }) => {
      acted.current = true
      if (!inst.done) hold(occId(inst.task.id, inst.key))
    },
    [hold],
  )
  useCheckWhenBack(onToggle)

  /* Journée bouclée : la dernière tâche du jour vient d'être cochée. */
  const prevToday = useRef(full?.today)
  useLayoutEffect(() => {
    if (!full || !data) return
    const prev = prevToday.current
    const t = full.today
    prevToday.current = t
    if (!prev || !acted.current) return
    if (!(t.total > 0 && t.done === t.total && prev.done < prev.total) || !partyDue(day, t.total)) return
    localStorage.setItem(PARTY_KEY, JSON.stringify({ day, total: t.total }))
    const colors = paletteValues(
      [...new Set(full.groups.find((g) => g.id === 'today')?.items.map((i) => data.catById.get(i.task.categoryId ?? '')?.color))].filter(
        (c): c is ColorKey => !!c,
      ),
    )
    const r = ringRef.current?.getBoundingClientRect()
    setTimeout(() => {
      confetti(colors, r ? r.left + r.width / 2 : innerWidth / 2, r ? r.top + r.height / 2 : 120, true)
      cheer()
    }, 450)
    setTimeout(() => setParty({ count: t.total, seed: Math.floor(Math.random() * 1000) }), 1100)
  }, [full, data, day])

  /* Une ligne cochée reste dans son groupe le temps de l'animation, même si elle doit en changer. */
  const placed = useRef(new Map<string, Group>())
  const groups = useMemo(() => {
    if (!list) return []
    const gs = list.groups.map((g) => ({ ...g, items: [...g.items] }))
    for (const id of held) {
      const from = placed.current.get(id)
      const now = gs.find((g) => g.items.some((i) => i.id === id))
      if (!from || !now || now.id === from.id) continue
      const inst = now.items.find((i) => i.id === id)!
      now.items = now.items.filter((i) => i.id !== id)
      let target = gs.find((g) => g.id === from.id)
      if (!target) gs.push((target = { ...from, items: [] }))
      target.items.push(inst)
    }
    const order = ['late', 'today', 'tomorrow']
    const rank = (g: Group) => (order.includes(g.id) ? order.indexOf(g.id) : g.id.startsWith('day:') ? 3 : g.id === 'later' ? 8 : 9)
    const view = asPending(held)
    return gs
      .filter((g) => g.items.length)
      .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
      .map((g) => ({ ...g, items: g.items.sort((a, b) => compareInstances(view(a), view(b))) }))
  }, [list, held])
  useLayoutEffect(() => {
    const m = new Map<string, Group>()
    for (const g of groups) for (const i of g.items) m.set(i.id, { ...g, items: [] })
    placed.current = m
  }, [groups])

  if (!data || !full || !list) return null
  const today = full.today
  const empty = groups.length === 0
  const filterCat = filter ? data.catById.get(filter) : undefined

  return (
    <div className="pb-[calc(var(--bottom)+96px)] md:pb-28">
      <Header
        title="Tâches"
        below={
          <div className="mx-auto max-w-2xl md:px-3">
            <div ref={ringRef} className="mt-1.5 flex items-center gap-3 px-5">
              <Ring value={today.done} total={today.total} label={`${today.done} tâches faites sur ${today.total}`} />
              <div className="flex flex-col gap-px">
                <span className="text-[15px] font-semibold">{longDate(day, day)}</span>
                <span className="text-[13px] text-ink-2">
                  {today.total === 0 ? (
                    "Rien de prévu aujourd'hui"
                  ) : (
                    <>
                      <RollingNumber value={today.done} /> sur {today.total} faite{today.done > 1 ? 's' : ''} aujourd'hui
                    </>
                  )}
                </span>
              </div>
            </div>
            <div className="scrollbar-none flex gap-2 overflow-x-auto px-5 pt-4 pb-2">
              <Chip color="var(--accent)" soft="var(--accent-soft)" dot={false} on={!filter} onClick={() => setPref('filter', undefined)}>
                Toutes
              </Chip>
              {data.categories.map((c) => (
                <Chip
                  key={c.id}
                  color={catColor(c.color)}
                  soft={catSoft(c.color)}
                  on={filter === c.id}
                  onClick={() => setPref('filter', filter === c.id ? undefined : c.id)}
                >
                  {c.name}
                </Chip>
              ))}
              <button
                type="button"
                onClick={() => navigate('categories')}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-ink-3/60 px-3.5 text-[14px] font-medium text-ink-2"
              >
                <Pencil size={15} strokeWidth={2} />
                Gérer
              </button>
            </div>
          </div>
        }
      />

      <main className="mx-auto max-w-2xl px-5 md:px-8">
        {empty &&
          (filterCat ? (
            <Empty title={`Rien en ${filterCat.name.toLocaleLowerCase('fr')}`}>Ajoute une tâche en bas de l'écran : elle ira dans cette catégorie.</Empty>
          ) : (
            <Empty title="Rien à faire pour l'instant">Ajoute ta première tâche en bas de l'écran.</Empty>
          ))}
        {groups.map((g) => (
          <motion.section key={g.id} layout="position" className="mt-[18px]">
            <Overline as="h2" className={cx('mb-0.5', g.late && 'text-urgent')}>
              {g.label}
            </Overline>
            <AnimatePresence initial={false}>
              {g.items.map((inst) => (
                <TaskRow
                  key={inst.id}
                  inst={inst}
                  category={data.catById.get(inst.task.categoryId ?? '')}
                  meta={rowMeta(inst, g.id === 'late' || g.id === 'later')}
                  onToggle={onToggle}
                />
              ))}
            </AnimatePresence>
          </motion.section>
        ))}
      </main>

      <AddBar categoryId={filter} />
      <DayParty open={!!party} count={party?.count ?? 0} seed={party?.seed ?? 0} onClose={() => setParty(null)} />
    </div>
  )
}
