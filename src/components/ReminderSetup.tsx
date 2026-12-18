import { BellRing } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isNative } from '../lib/native'
import { askReminderAccess, exactAlarms, openExactAlarmSettings, reminderAccess } from '../lib/notifications'
import { getPrefs, setPref } from '../lib/prefs'
import { Sheet } from './Sheet'
import { Button } from './ui'

/**
 * Au premier lancement de l'app Android : demander une fois le droit d'envoyer des notifications,
 * puis, s'il manque, celui des alarmes à l'heure exacte. Ensuite, c'est dans les réglages.
 */
export function ReminderSetup() {
  const [step, setStep] = useState<'notif' | 'exact' | null>(null)

  useEffect(() => {
    if (!isNative || getPrefs().remindersSetUp) return
    const t = setTimeout(async () => {
      if ((await reminderAccess()) !== 'granted') setStep('notif')
      else if (!(await exactAlarms())) setStep('exact')
      else setPref('remindersSetUp', true)
    }, 1200)
    return () => clearTimeout(t)
  }, [])

  const finish = () => {
    setPref('remindersSetUp', true)
    setStep(null)
  }

  return (
    <Sheet open={step !== null} onClose={finish}>
      <div className="pt-4 pb-2 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-accent-soft text-accent">
          <BellRing size={28} strokeWidth={1.75} />
        </span>
        <h2 className="mt-4 font-display text-[24px] font-medium tracking-tight">
          {step === 'exact' ? 'Pile à l’heure' : 'Les rappels'}
        </h2>
        <p className="mx-auto mt-2 max-w-xs text-[16px] leading-relaxed text-ink-2">
          {step === 'exact'
            ? 'Pour que les rappels tombent à la minute près, autorise aussi « Alarmes et rappels » pour Nest.'
            : 'Nest te prévient au bon moment, même sans réseau. Il faut juste l’autoriser une fois.'}
        </p>
        <Button
          variant="primary"
          size="lg"
          className="mt-6 w-full"
          onClick={async () => {
            if (step === 'exact') {
              await openExactAlarmSettings()
              finish()
              return
            }
            const access = await askReminderAccess()
            if (access === 'granted' && !(await exactAlarms())) setStep('exact')
            else finish()
          }}
        >
          {step === 'exact' ? 'Ouvrir le réglage' : 'Autoriser'}
        </Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={finish}>
          Plus tard
        </Button>
      </div>
    </Sheet>
  )
}
