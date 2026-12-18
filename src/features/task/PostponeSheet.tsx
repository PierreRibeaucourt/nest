import { CalendarArrowUp, CalendarDays, SkipForward, Sofa, Sunrise } from 'lucide-react'
import { useState } from 'react'
import { MiniCalendar } from '../../components/MiniCalendar'
import { Sheet, SheetAction } from '../../components/Sheet'
import { toast } from '../../components/toast'
import { iconProps } from '../../components/ui'
import { postponeInstance, skipInstance, uncompleteInstance } from '../../lib/actions'
import { addDays, nextMonday, shortDate, thisWeekend, today } from '../../lib/dates'
import { tap } from '../../lib/feedback'
import type { Instance } from '../../lib/recurrence'

/** Reporter : demain, ce week-end, lundi prochain ou un jour au choix ; passer cette fois. */
export function PostponeSheet({ inst, open, onClose }: { inst: Instance; open: boolean; onClose: () => void }) {
  const [picking, setPicking] = useState(false)
  const day = today()
  const recurring = !!inst.task.repeat
  const close = () => {
    setPicking(false)
    onClose()
  }
  const to = (date: string) => {
    tap()
    void postponeInstance(inst, date)
    toast(date === addDays(day, 1) ? 'Reportée à demain' : `Reportée au ${shortDate(date)}`)
    close()
  }
  const weekend = thisWeekend(day)
  return (
    <Sheet open={open} onClose={close} title="Reporter">
      {picking ? (
        <MiniCalendar value={inst.date ?? undefined} min={day} onChange={to} />
      ) : (
        <>
          <SheetAction icon={<Sunrise {...iconProps} />} detail={shortDate(addDays(day, 1))} onClick={() => to(addDays(day, 1))}>
            Demain
          </SheetAction>
          {weekend !== day && weekend !== addDays(day, 1) && (
            <SheetAction icon={<Sofa {...iconProps} />} detail={shortDate(weekend)} onClick={() => to(weekend)}>
              Ce week-end
            </SheetAction>
          )}
          <SheetAction icon={<CalendarArrowUp {...iconProps} />} detail={shortDate(nextMonday(day))} onClick={() => to(nextMonday(day))}>
            Lundi prochain
          </SheetAction>
          <SheetAction icon={<CalendarDays {...iconProps} />} onClick={() => setPicking(true)}>
            Choisir un jour
          </SheetAction>
          {recurring && (
            <SheetAction
              icon={<SkipForward {...iconProps} />}
              onClick={() => {
                tap()
                void skipInstance(inst)
                toast('Passée pour cette fois', { label: 'Annuler', run: () => void uncompleteInstance(inst) })
                close()
              }}
            >
              Passer cette fois
            </SheetAction>
          )}
        </>
      )}
    </Sheet>
  )
}
