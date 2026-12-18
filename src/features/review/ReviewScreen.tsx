import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { confetti } from '../../components/effects'
import { addDays, dayName, dayNumber, monthName, weekStartOf, weekday } from '../../lib/dates'
import { cheer } from '../../lib/feedback'
import { useData, useToday } from '../../lib/hooks'
import { isNative } from '../../lib/native'
import { catColor, paletteValues } from '../../lib/palette'
import { weekReview } from '../../lib/plan'
import { goBack, navigate } from '../../lib/router'
import type { ColorKey } from '../../lib/types'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** « du 14 au 20 décembre », « du 28 décembre au 3 janvier ». */
function weekLabel(from: string, to: string): string {
  const sameMonth = from.slice(0, 7) === to.slice(0, 7)
  const d1 = dayNumber(from) === 1 ? '1er' : dayNumber(from)
  return sameMonth ? `Semaine du ${d1} au ${dayNumber(to)} ${monthName(to)}` : `Semaine du ${d1} ${monthName(from)} au ${dayNumber(to)} ${monthName(to)}`
}

/** Le bilan à ouvrir par défaut : la semaine en cours, sauf le lundi (la semaine qui vient de finir). */
export function defaultWeek(day: string): string {
  return weekday(day) === 1 ? addDays(weekStartOf(day), -7) : weekStartOf(day)
}

function CountUp({ to, onDone }: { to: number; onDone: () => void }) {
  const v = useMotionValue(0)
  const text = useTransform(v, (x) => String(Math.round(x)))
  useEffect(() => {
    if (reduced()) {
      v.set(to)
      onDone()
      return
    }
    const a = animate(v, to, { duration: Math.min(1.8, 0.6 + to * 0.04), ease: [0.2, 0.7, 0.3, 1], delay: 0.35, onComplete: onDone })
    return () => a.stop()
  }, [to, v, onDone])
  return <motion.span aria-hidden>{text}</motion.span>
}

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring' as const, stiffness: 260, damping: 26, delay },
})

export function ReviewScreen({ week }: { week?: string }) {
  const data = useData()
  const today = useToday()
  const start = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? weekStartOf(week) : defaultWeek(today)
  const [run, setRun] = useState(0)
  // Fond sombre : les icônes de la barre d'état passent en clair le temps du bilan.
  useEffect(() => {
    if (!isNative) return
    void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {})
    return () => void SystemBars.setStyle({ style: SystemBarsStyle.Default }).catch(() => {})
  }, [])
  const review = useMemo(() => (data ? weekReview(data.tasks, data.occs, start) : null), [data, start])

  const colors = useMemo(() => {
    if (!data || !review) return []
    const keys = review.byCategory.map((c) => data.catById.get(c.categoryId ?? '')?.color).filter((c): c is ColorKey => !!c)
    return paletteValues(keys)
  }, [data, review])

  const counted = useMemo(
    () => () => {
      if (!review?.total) return
      confetti(colors, innerWidth / 2, innerHeight * 0.3, true)
      cheer()
    },
    [review?.total, colors],
  )

  if (!data || !review) return null
  const close = () => goBack('agenda')
  const max = Math.max(1, ...review.byCategory.map((c) => c.count))
  const barsEnd = 1.2 + review.byCategory.length * 0.18
  const highlights: string[] = []
  if (review.bestDay) highlights.push(`Ta plus grosse journée : ${dayName(review.bestDay.date)}, ${review.bestDay.count} tâches`)
  if (review.urgent) highlights.push(review.urgent > 1 ? `${review.urgent} urgences réglées` : 'Une urgence réglée')
  for (const p of review.packed.slice(0, 3)) highlights.push(`${p.title} : liste bouclée, ${p.count} sur ${p.count}`)
  const isCurrent = start === weekStartOf(today)

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-deep text-deep-ink">
      <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-xl flex-col px-6 pb-6">
        <div className="-mx-2.5 flex items-center gap-1 pt-3">
          <button
            type="button"
            aria-label="Semaine précédente"
            onClick={() => navigate(`bilan/${addDays(start, -7)}`, { replace: true })}
            className="grid size-11 place-items-center rounded-full text-deep-ink/80 hover:bg-white/10"
          >
            <ChevronLeft size={20} strokeWidth={2} />
          </button>
          <span className="min-w-0 flex-1 truncate text-center text-[14px] text-deep-ink/80">{weekLabel(review.from, review.to)}</span>
          <button
            type="button"
            aria-label="Semaine suivante"
            disabled={isCurrent}
            onClick={() => navigate(`bilan/${addDays(start, 7)}`, { replace: true })}
            className="grid size-11 place-items-center rounded-full text-deep-ink/80 hover:bg-white/10 disabled:opacity-30"
          >
            <ChevronRight size={20} strokeWidth={2} />
          </button>
          <button type="button" aria-label="Fermer le bilan" onClick={close} className="grid size-11 place-items-center rounded-full hover:bg-white/10">
            <X size={22} strokeWidth={2} />
          </button>
        </div>

        <div key={`${start}-${run}`} className="flex flex-1 flex-col">
          {review.total === 0 ? (
            <>
              <motion.h1 {...rise(0.05)} className="mt-10 font-display text-[36px] leading-[1.1] font-medium tracking-[-0.02em]">
                Une semaine tout en douceur
              </motion.h1>
              <motion.p {...rise(0.25)} className="mt-4 text-[18px] leading-relaxed text-deep-ink/80">
                Rien de coché cette semaine. Ça arrive, et c'est très bien aussi. La suivante t'attend.
              </motion.p>
            </>
          ) : (
            <>
              <motion.h1 {...rise(0.05)} className="mt-2.5 font-display text-[36px] leading-[1.1] font-medium tracking-[-0.02em]">
                {review.total >= 5 ? "Whoah, regarde tout ce que t'as fait !" : "Regarde ce que t'as fait !"}
              </motion.h1>
              <div className="mt-[18px] flex flex-col">
                <span className="font-display text-[104px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                  <CountUp to={review.total} onDone={counted} />
                  <span className="sr-only">{review.total}</span>
                </span>
                <motion.span {...rise(0.4)} className="text-[18px] text-deep-ink/80">
                  {review.total > 1 ? 'tâches faites' : 'tâche faite'} {isCurrent ? 'cette semaine' : 'cette semaine-là'}
                </motion.span>
              </div>

              <div className="mt-[26px] flex flex-col gap-2.5">
                {review.byCategory.map((c, i) => {
                  const cat = data.catById.get(c.categoryId ?? '')
                  const delay = 1.1 + i * 0.18
                  return (
                    <div key={c.categoryId ?? 'none'} className="flex h-[22px] items-center gap-3">
                      <span className="w-24 shrink-0 truncate text-[14px]">{cat?.name ?? 'Sans catégorie'}</span>
                      <span className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
                        <motion.span
                          className="block h-full rounded-full"
                          style={{ background: cat ? catColor(cat.color) : 'var(--deep-ink)' }}
                          initial={{ width: 0 }}
                          animate={{ width: `${(c.count / max) * 100}%` }}
                          transition={{ type: 'spring', stiffness: 90, damping: 15, delay }}
                        />
                      </span>
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: delay + 0.2 }}
                        className="w-6 shrink-0 text-right text-[16px] font-semibold tabular-nums"
                      >
                        {c.count}
                      </motion.span>
                    </div>
                  )
                })}
              </div>

              {highlights.length > 0 && (
                <ul className="mt-6 text-[16px] leading-[1.35]">
                  {highlights.map((h, i) => (
                    <motion.li key={h} {...rise(barsEnd + i * 0.15)} className="border-t border-white/15 py-2.5 last:border-b">
                      {h}
                    </motion.li>
                  ))}
                </ul>
              )}
            </>
          )}

          <motion.div {...rise(review.total ? barsEnd + highlights.length * 0.15 + 0.2 : 0.5)} className="mt-auto flex items-center gap-2.5 pt-8">
            <button
              type="button"
              onClick={close}
              className="h-[52px] flex-1 rounded-full bg-deep-ink text-[17px] font-semibold text-deep transition-transform active:scale-[0.97]"
            >
              Continuer
            </button>
            {review.total > 0 && (
              <button
                type="button"
                onClick={() => setRun((r) => r + 1)}
                className="h-[52px] rounded-full bg-white/12 px-[18px] text-[16px] font-medium transition-transform active:scale-[0.97]"
              >
                Revoir
              </button>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  )
}
