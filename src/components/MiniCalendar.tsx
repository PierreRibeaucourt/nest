import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { addMonths, capitalize, dayNumber, longDate, monthName, monthOf, today } from '../lib/dates'
import { tap } from '../lib/feedback'
import { monthGrid } from '../lib/plan'
import { IconButton, cx } from './ui'

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/** Petit calendrier pour choisir un jour, dans les volets. */
export function MiniCalendar({ value, onChange, min }: { value?: string; onChange: (d: string) => void; min?: string }) {
  const day = today()
  const [month, setMonth] = useState(monthOf(value ?? day))
  const first = `${month}-01`
  return (
    <div>
      <div className="-mx-2 flex items-center justify-between">
        <IconButton label="Mois précédent" onClick={() => setMonth(monthOf(addMonths(first, -1)))}>
          <ChevronLeft size={20} strokeWidth={2} />
        </IconButton>
        <span className="text-[16px] font-semibold">
          {capitalize(monthName(first))} {month.slice(0, 4)}
        </span>
        <IconButton label="Mois suivant" onClick={() => setMonth(monthOf(addMonths(first, 1)))}>
          <ChevronRight size={20} strokeWidth={2} />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 pb-1 text-center text-[12px] font-semibold text-ink-2" aria-hidden>
        {LETTERS.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {monthGrid(month).map((d) => {
          const out = monthOf(d) !== month
          const on = d === value
          const disabled = out || (!!min && d < min)
          return (
            <button
              key={d}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              aria-label={longDate(d)}
              onClick={() => {
                tap()
                onChange(d)
              }}
              className="grid h-11 place-items-center disabled:pointer-events-none"
            >
              <span
                className={cx(
                  'grid size-9 place-items-center rounded-full text-[15px] tabular-nums transition-colors',
                  out ? 'invisible' : disabled ? 'text-ink-3' : '',
                  on ? 'bg-accent font-semibold text-accent-ink' : d === day ? 'font-semibold text-accent ring-[1.5px] ring-accent' : '',
                )}
              >
                {dayNumber(d)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
