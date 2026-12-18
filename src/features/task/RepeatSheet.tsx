import { Check } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Sheet } from '../../components/Sheet'
import { Button, Stepper, Toggle, cx } from '../../components/ui'
import { setRepeat } from '../../lib/actions'
import { WEEKDAYS, addMonths, capitalize, today, weekday } from '../../lib/dates'
import { tap } from '../../lib/feedback'
import { describeRepeat, monthlyText } from '../../lib/texts'
import type { Repeat, RepeatUnit, Task } from '../../lib/types'

const PRESETS: { id: string; repeat?: Repeat }[] = [
  { id: 'none' },
  { id: 'day', repeat: { unit: 'day', every: 1 } },
  { id: 'week', repeat: { unit: 'week', every: 1 } },
  { id: 'week2', repeat: { unit: 'week', every: 2 } },
  { id: 'month', repeat: { unit: 'month', every: 1, monthly: 'date' } },
  { id: 'year', repeat: { unit: 'year', every: 1 } },
]

/** Une règle correspond à un raccourci si elle n'a rien de plus (jours choisis, « après la dernière fois »…). */
function matches(p: Repeat | undefined, r: Repeat | undefined, start: string): boolean {
  if (!p || !r) return !p && !r
  const wd = r.weekdays ?? []
  return (
    p.unit === r.unit &&
    p.every === r.every &&
    r.from !== 'done' &&
    (wd.length === 0 || (wd.length === 1 && wd[0] === weekday(start))) &&
    (r.monthly ?? 'date') === (p.monthly ?? 'date')
  )
}

const UNITS: { unit: RepeatUnit; one: string; many: string }[] = [
  { unit: 'day', one: 'jour', many: 'jours' },
  { unit: 'week', one: 'semaine', many: 'semaines' },
  { unit: 'month', one: 'mois', many: 'mois' },
  { unit: 'year', one: 'an', many: 'ans' },
]

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-sunken p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => {
            tap()
            onChange(o.id)
          }}
          className={cx(
            'h-9 flex-1 rounded-full px-2 text-[14px] font-medium transition-colors',
            value === o.id ? 'bg-surface text-ink shadow-sm' : 'text-ink-2',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-4">
      <div className="mb-2 text-[13px] font-semibold text-ink-2">{label}</div>
      {children}
    </div>
  )
}

/** Répéter : les cas courants en un toucher, et « Personnaliser » pour le reste. */
export function RepeatSheet({ task, open, onClose }: { task: Task; open: boolean; onClose: () => void }) {
  const start = task.date ?? today()
  const r = task.repeat
  const preset = PRESETS.find((p) => matches(p.repeat, r, start))
  const [custom, setCustom] = useState(false)
  const showCustom = custom || (!!r && !preset)
  const apply = (next?: Repeat) => {
    tap()
    void setRepeat(task, next)
  }
  const label = (p: (typeof PRESETS)[number]) =>
    p.id === 'none'
      ? 'Une seule fois'
      : p.id === 'week'
        ? `Toutes les semaines, le ${WEEKDAYS[weekday(start) - 1]}`
        : p.id === 'week2'
          ? `Toutes les 2 semaines, le ${WEEKDAYS[weekday(start) - 1]}`
          : describeRepeat(p.repeat, start)

  const edit = (changes: Partial<Repeat>) => apply({ ...(r ?? { unit: 'week', every: 1 }), ...changes })
  const unit = r?.unit ?? 'week'
  const every = r?.every ?? 1
  const floating = r?.from === 'done'
  const days = r?.weekdays?.length ? r.weekdays : [weekday(start)]

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Répéter"
      footer={
        <Button variant="primary" size="lg" className="w-full" onClick={onClose}>
          OK
        </Button>
      }
    >
      <div role="radiogroup" aria-label="Répétition">
        {PRESETS.map((p) => {
          const on = !showCustom && preset?.id === p.id
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setCustom(false)
                apply(p.repeat && { ...p.repeat, until: r?.until })
              }}
              className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 text-left text-[16px] hover:bg-sunken"
            >
              <span className="flex-1">{label(p)}</span>
              {on && <Check size={20} strokeWidth={2.2} className="text-accent" />}
            </button>
          )
        })}
        <button
          type="button"
          role="radio"
          aria-checked={showCustom}
          onClick={() => {
            setCustom(true)
            if (!r) apply({ unit: 'week', every: 1 })
          }}
          className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 text-left text-[16px] hover:bg-sunken"
        >
          <span className="flex-1">Personnaliser…</span>
          {showCustom && <Check size={20} strokeWidth={2.2} className="text-accent" />}
        </button>
      </div>

      {showCustom && r && (
        <div className="mt-2 border-t border-line pt-4">
          <p className="font-display text-[20px] leading-snug font-medium text-accent">{describeRepeat(r, start)}</p>

          <Field label="Fréquence">
            <div className="flex flex-wrap items-center gap-2">
              <Stepper value={every} onChange={(v) => edit({ every: v })} suffix={(v) => (v > 1 ? UNITS.find((u) => u.unit === unit)!.many : UNITS.find((u) => u.unit === unit)!.one)} />
            </div>
            <div className="mt-2">
              <Segmented
                label="Unité"
                value={unit}
                options={UNITS.map((u) => ({ id: u.unit, label: capitalize(every > 1 ? u.many : u.one) }))}
                onChange={(v) => edit({ unit: v, weekdays: undefined, monthly: v === 'month' ? 'date' : undefined })}
              />
            </div>
          </Field>

          <Field label="On compte">
            <Segmented
              label="On compte"
              value={floating ? 'done' : 'schedule'}
              options={[
                { id: 'schedule', label: 'Sur le calendrier' },
                { id: 'done', label: 'Après la dernière fois' },
              ]}
              onChange={(v) => edit({ from: v === 'done' ? 'done' : undefined })}
            />
            {floating && (
              <p className="mt-2 text-[14px] leading-snug text-ink-2">La prochaine fois se cale sur le jour où c'est fait, même en retard.</p>
            )}
          </Field>

          {unit === 'week' && !floating && (
            <Field label="Les jours">
              <div className="flex justify-between gap-1">
                {WEEKDAYS.map((w, i) => {
                  const d = i + 1
                  const on = days.includes(d)
                  return (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={on}
                      aria-label={capitalize(w)}
                      onClick={() => {
                        const next = on ? days.filter((x) => x !== d) : [...days, d]
                        if (next.length) edit({ weekdays: next.sort((a, b) => a - b) })
                      }}
                      className={cx(
                        'grid size-10 place-items-center rounded-full text-[14px] font-semibold transition-colors',
                        on ? 'bg-accent text-accent-ink' : 'bg-sunken text-ink-2',
                      )}
                    >
                      {w[0].toUpperCase()}
                    </button>
                  )
                })}
              </div>
            </Field>
          )}

          {unit === 'month' && !floating && (
            <Field label="Quel jour du mois">
              <Segmented
                label="Quel jour du mois"
                value={r.monthly ?? 'date'}
                options={[
                  { id: 'date', label: capitalize(monthlyText({ ...r, monthly: 'date' }, start)) },
                  { id: 'weekday', label: capitalize(monthlyText({ ...r, monthly: 'weekday' }, start)) },
                ]}
                onChange={(v) => edit({ monthly: v })}
              />
            </Field>
          )}

          <div className="mt-4 flex min-h-12 items-center gap-3">
            <span id="jusqu-au" className="flex-1 text-[16px]">
              Jusqu'à une date
            </span>
            {r.until && (
              <input
                type="date"
                aria-label="Dernier jour"
                value={r.until}
                min={start}
                onChange={(e) => e.target.value && edit({ until: e.target.value })}
                className="h-11 rounded-xl bg-sunken px-3 text-[15px] outline-none focus:ring-2 focus:ring-accent/40"
              />
            )}
            <Toggle labelledBy="jusqu-au" on={!!r.until} onChange={(on) => edit({ until: on ? addMonths(start, 3) : undefined })} />
          </div>
        </div>
      )}
    </Sheet>
  )
}
