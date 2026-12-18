import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { tick, tickEnd } from '../lib/feedback'
import { cx } from './ui'

export const ROW = 44
export const VISIBLE = 5
export const HOURS = Array.from({ length: 24 }, (_, i) => i)
export const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)
export const pad = (n: number) => String(n).padStart(2, '0')
const hasScrollEnd = typeof window !== 'undefined' && 'onscrollend' in window

/**
 * L'heure en deux roues, comme un réveil : les heures, puis les minutes de 5 en 5.
 * La roue s'arrête sur une valeur : elle est choisie. `dimmed` : pas encore d'heure, la roue
 * est grisée et le premier mouvement en choisit une.
 */
export function TimeWheel({ value, onChange, dimmed }: { value: string; onChange: (time: string) => void; dimmed?: boolean }) {
  const [h, m] = value.split(':').map(Number)
  const minutes = MINUTES.includes(m) ? MINUTES : [...MINUTES, m].sort((a, b) => a - b)
  // La dernière heure choisie : une roue s'arrête parfois avant que l'autre ait reçu la valeur à jour.
  const latest = useRef({ h, m })
  useEffect(() => {
    latest.current = { h, m }
  }, [h, m])
  const set = (next: { h: number; m: number }) => {
    latest.current = next
    onChange(`${pad(next.h)}:${pad(next.m)}`)
  }

  return (
    <div
      className={cx('relative flex justify-center gap-1 transition-opacity duration-300', dimmed && 'opacity-45')}
      style={{ height: ROW * VISIBLE }}
    >
      <WheelBand />
      <Wheel label="Heures" values={HOURS} value={h} force={dimmed} onPick={(v) => set({ ...latest.current, h: v })} />
      <span aria-hidden className="relative grid w-4 place-items-center pb-1 text-[24px] font-semibold text-ink">
        :
      </span>
      <Wheel label="Minutes" values={minutes} value={m} force={dimmed} onPick={(v) => set({ ...latest.current, m: v })} />
    </div>
  )
}

/** Le bandeau derrière la valeur choisie, au milieu des roues. */
export function WheelBand({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cx('pointer-events-none absolute inset-x-6 rounded-2xl bg-sunken', className)}
      style={{ top: ROW * 2, height: ROW }}
    />
  )
}

/** Une roue : la valeur sous le bandeau est choisie quand la roue s'arrête. */
export function Wheel({
  label,
  values,
  value,
  force,
  onPick,
  format = pad,
  className,
}: {
  label: string
  values: number[]
  value: number
  force?: boolean
  onPick: (v: number) => void
  /** Texte d'une valeur : deux chiffres par défaut. */
  format?: (v: number) => string
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const index = Math.max(0, values.indexOf(value))
  const [shown, setShown] = useState(index)
  const shownRef = useRef(index)
  const picked = useRef(index)
  const auto = useRef(false)
  const timer = useRef(0)
  const id = `roue-${label}`

  const clamp = (i: number) => Math.min(values.length - 1, Math.max(0, i))
  const at = () => clamp(Math.round((ref.current?.scrollTop ?? 0) / ROW))

  // Place de départ, sans animation. Ce n'est pas un choix : le défilement qu'il provoque ne compte pas.
  useLayoutEffect(() => {
    if (!ref.current || index === 0) return
    auto.current = true
    ref.current.scrollTop = index * ROW
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Valeur choisie ailleurs (un raccourci) : la roue y tourne d'elle-même.
  useEffect(() => {
    if (index === picked.current || !ref.current) return
    picked.current = index
    auto.current = true
    ref.current.scrollTo({ top: index * ROW, behavior: 'smooth' })
  }, [index])

  const settle = () => {
    window.clearTimeout(timer.current)
    tickEnd()
    const i = at()
    const wasAuto = auto.current
    auto.current = false
    if (wasAuto && i === picked.current) return
    if (i === picked.current && !force) return
    picked.current = i
    onPick(values[i])
  }

  const onScroll = () => {
    const i = at()
    if (i !== shownRef.current) {
      shownRef.current = i
      setShown(i)
      if (!auto.current) tick()
    }
    if (!hasScrollEnd) {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(settle, 160)
    }
  }

  const go = (i: number) => {
    auto.current = false
    ref.current?.scrollTo({ top: clamp(i) * ROW, behavior: 'smooth' })
  }

  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3 }[e.key]
    if (step) go(shown + step)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(values.length - 1)
    else return
    e.preventDefault()
  }

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      aria-activedescendant={`${id}-${values[shown]}`}
      tabIndex={0}
      onScroll={onScroll}
      onScrollEnd={hasScrollEnd ? settle : undefined}
      onPointerDown={() => (auto.current = false)}
      onWheel={() => (auto.current = false)}
      onKeyDown={onKey}
      className={cx(
        'scrollbar-none relative snap-y snap-mandatory overflow-y-scroll overscroll-contain rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
        className ?? 'w-[76px] text-[22px] tabular-nums',
      )}
      style={{
        maskImage: 'linear-gradient(to bottom, transparent, #000 32%, #000 68%, transparent)',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 32%, #000 68%, transparent)',
      }}
    >
      <div aria-hidden style={{ height: ROW * 2 }} />
      {values.map((v, i) => (
        <div
          key={v}
          id={`${id}-${v}`}
          role="option"
          aria-selected={i === shown}
          onClick={() => go(i)}
          className={cx(
            'grid snap-center place-items-center whitespace-nowrap transition-[color,transform] duration-150 select-none',
            i === shown ? 'scale-110 font-semibold text-ink' : 'scale-90 text-ink-3',
          )}
          style={{ height: ROW }}
        >
          {format(v)}
        </div>
      ))}
      <div aria-hidden style={{ height: ROW * 2 }} />
    </div>
  )
}
