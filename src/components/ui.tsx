import { AnimatePresence, motion } from 'motion/react'
import { Minus, Plus } from 'lucide-react'
import { forwardRef, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export { cx }

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink font-semibold',
  secondary: 'bg-sunken text-ink font-medium',
  ghost: 'text-ink-2 hover:text-ink hover:bg-sunken',
  danger: 'text-urgent hover:bg-sunken font-medium',
}

type ButtonProps = Omit<ComponentProps<typeof motion.button>, 'children'> & {
  variant?: Variant
  icon?: ReactNode
  children?: ReactNode
  size?: 'md' | 'lg'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', icon, children, className, size = 'md', type = 'button', ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full select-none transition-colors disabled:opacity-40 disabled:pointer-events-none',
        size === 'lg' ? 'h-[54px] px-6 text-[17px]' : 'h-10 px-4 text-[15px]',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </motion.button>
  )
})

type IconButtonProps = Omit<ComponentProps<typeof motion.button>, 'children'> & {
  label: string
  children: ReactNode
  tone?: 'default' | 'accent'
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, children, className, tone = 'default', type = 'button', ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.88 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-30 disabled:pointer-events-none',
        tone === 'accent' ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:bg-sunken hover:text-ink',
        className,
      )}
      {...rest}
    >
      {children}
    </motion.button>
  )
})

export const iconProps = { size: 21, strokeWidth: 1.75 } as const

/**
 * Case ronde à la couleur de la catégorie : elle se remplit avec un ressort, puis la coche se
 * dessine. Ce n'est qu'un dessin : le bouton qui l'entoure porte le libellé.
 */
/**
 * Le rond à cocher. `progress` (0 à 1) : la part des sous-tâches cochées, qui le remplit comme un
 * camembert depuis le haut ; `from` : la part affichée la dernière fois, d'où elle grandit.
 */
export function CheckCircle({
  checked,
  size = 28,
  color = 'var(--accent)',
  progress = 0,
  from,
}: {
  checked: boolean
  size?: number
  color?: string
  progress?: number
  from?: number
}) {
  // Dans le bord de 2 px, un jour de 2 px, puis la part : un cercle de rayon r/2 tracé d'un trait de r.
  const box = size - 4
  const r = box / 2 - 2
  const part = checked ? 0 : Math.min(1, Math.max(0, progress))
  const start = checked ? 0 : Math.min(1, Math.max(0, from ?? part))
  return (
    <motion.span
      aria-hidden
      className="relative grid shrink-0 place-items-center rounded-full border-2 transition-colors duration-200"
      style={{ width: size, height: size, borderColor: color, backgroundColor: checked ? color : 'transparent' }}
      animate={checked ? { scale: [1, 0.78, 1.14, 1] } : { scale: 1 }}
      transition={{ duration: 0.42, times: [0, 0.22, 0.62, 1] }}
    >
      {(part > 0 || start > 0) && (
        <svg viewBox={`0 0 ${box} ${box}`} className="absolute inset-0 size-full -rotate-90">
          <motion.circle
            cx={box / 2}
            cy={box / 2}
            r={r / 2}
            fill="none"
            stroke={color}
            strokeWidth={r}
            initial={{ pathLength: start }}
            animate={{ pathLength: part }}
            transition={{ type: 'spring', stiffness: 140, damping: 22, delay: start !== part ? 0.2 : 0 }}
          />
        </svg>
      )}
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} className="relative">
        <motion.path
          d="M5 12.5l4.3 4.3L19 7.3"
          fill="none"
          stroke="var(--check-ink)"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: checked ? 0.26 : 0.12, delay: checked ? 0.1 : 0, ease: 'easeOut' }}
        />
      </svg>
    </motion.span>
  )
}

/** Un trait traverse le texte de gauche à droite quand la ligne est cochée. */
export function Strike({ on, children, className }: { on: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cx('relative inline', className)}>
      <span className={cx('transition-colors duration-300', on ? 'text-ink-2' : '')}>{children}</span>
      <motion.span
        aria-hidden
        className="pointer-events-none absolute left-0 right-0 top-[55%] h-[1.5px] origin-left rounded-full bg-ink-3"
        initial={false}
        animate={{ scaleX: on ? 1 : 0 }}
        transition={{ duration: on ? 0.34 : 0.18, delay: on ? 0.12 : 0, ease: [0.65, 0, 0.35, 1] }}
      />
    </span>
  )
}

/** Nombre qui défile vers le haut ou le bas quand il change. */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
  const prev = useRef(value)
  const dir = value >= prev.current ? 1 : -1
  useEffect(() => {
    prev.current = value
  }, [value])
  return (
    <span className={cx('relative inline-grid overflow-hidden tabular-nums', className)}>
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.span
          key={value}
          custom={dir}
          initial={{ y: `${dir * 70}%`, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: `${dir * -70}%`, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  suffix,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  suffix?: (v: number) => string
}) {
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-sunken p-1">
      <IconButton label="Moins" className="size-9" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus size={16} strokeWidth={2} />
      </IconButton>
      <span className="min-w-[6.5rem] text-center text-[15px] font-medium">
        <RollingNumber value={value} /> {suffix?.(value)}
      </span>
      <IconButton label="Plus" className="size-9" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus size={16} strokeWidth={2} />
      </IconButton>
    </div>
  )
}

export const inputClass =
  'w-full rounded-2xl bg-sunken px-4 py-3 text-[16px] text-ink placeholder:text-ink-2 outline-none transition-shadow focus:ring-2 focus:ring-accent/40'

export const Input = forwardRef<HTMLInputElement, ComponentProps<'input'>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(inputClass, className)} {...rest} />
})

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block px-1 text-[13px] font-medium text-ink-2">
      {children}
    </label>
  )
}

export function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx('font-display text-[23px] font-medium tracking-tight text-ink', className)}>{children}</h2>
}

export function Overline({ children, className, as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'h2' }) {
  return (
    <Tag className={cx('text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2', className)}>{children}</Tag>
  )
}

export function Toggle({
  on,
  onChange,
  label,
  labelledBy,
}: {
  on: boolean
  onChange: (v: boolean) => void
  label?: string
  labelledBy?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!on)}
      className={cx('relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors', on ? 'bg-accent' : 'bg-line')}
    >
      <motion.span
        className="absolute top-[3px] left-[3px] size-6 rounded-full bg-white shadow-sm"
        animate={{ x: on ? 20 : 0 }}
        transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      />
    </button>
  )
}

/** Point d'exclamation rouge, devant le nom d'une tâche urgente. */
export function UrgentMark({ size = 19, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--urgent)"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label="Urgent"
      className={cx('shrink-0', className)}
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="7.5" y2="12.5" />
      <line x1="12" x2="12.01" y1="16.5" y2="16.5" />
    </svg>
  )
}

/** Pastille de catégorie : un point de couleur et le nom ; pleine quand elle est choisie. */
/** Raccourci en tuile : un intitulé, un détail (l'heure), allumé quand il est choisi. */
export function Tile({ label, detail, on, onClick }: { label: string; detail: string; on?: boolean; onClick: () => void }) {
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

export function Chip({
  color,
  soft,
  on,
  onClick,
  children,
  dot = true,
  className,
}: {
  color: string
  soft: string
  on: boolean
  onClick: () => void
  children: ReactNode
  dot?: boolean
  className?: string
}) {
  return (
    <motion.button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      whileTap={{ scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className={cx(
        'flex h-9 shrink-0 items-center gap-[7px] rounded-full border-[1.5px] px-3.5 text-[14px] font-medium transition-colors duration-200',
        on ? 'text-ink' : 'border-line bg-surface text-ink-2',
        className,
      )}
      style={on ? { background: soft, borderColor: color } : undefined}
    >
      {dot && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </motion.button>
  )
}

/** Anneau de progression : il se remplit avec un léger dépassement. */
export function Ring({ value, total, size = 40, stroke = 4, label }: { value: number; total: number; size?: number; stroke?: number; label: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const k = total ? Math.min(1, value / total) : 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        initial={false}
        animate={{ strokeDashoffset: c * (1 - k), opacity: k > 0 ? 1 : 0 }}
        transition={{ type: 'spring', stiffness: 120, damping: 14 }}
      />
    </svg>
  )
}

/** Petit hook : vrai sur un écran large. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => matchMedia('(min-width: 768px)').matches)
  useEffect(() => {
    const m = matchMedia('(min-width: 768px)')
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}
