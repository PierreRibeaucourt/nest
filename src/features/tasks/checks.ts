import { useCallback, useEffect, useRef, useState } from 'react'
import { completeInstance, uncompleteInstance } from '../../lib/actions'
import { done as doneFeedback, tap } from '../../lib/feedback'
import type { Instance } from '../../lib/recurrence'

/** Coche ou décoche une tâche, avec la vibration qui va avec. */
export async function toggleInstance(inst: Pick<Instance, 'task' | 'key' | 'done' | 'skipped'>) {
  if (inst.done || inst.skipped) {
    tap()
    await uncompleteInstance(inst)
  } else {
    doneFeedback()
    await completeInstance(inst)
  }
}

/*
 * « C'est fait » dans le détail : l'écran revient à la liste, et la ligne s'y coche sous les yeux.
 * Le détail dépose la tâche ici ; la liste qui s'affiche la coche. Si aucune liste ne la prend
 * (on revient ailleurs), elle est cochée quand même un instant plus tard.
 */
let pending: { inst: Pick<Instance, 'task' | 'key'>; timer: ReturnType<typeof setTimeout> } | null = null

export function checkWhenBack(inst: Pick<Instance, 'task' | 'key'>) {
  if (pending) clearTimeout(pending.timer)
  const timer = setTimeout(() => {
    pending = null
    void completeInstance(inst)
  }, 1400)
  pending = { inst, timer }
}

/** Dans une liste : coche la tâche laissée par le détail, après l'apparition de l'écran. */
export function useCheckWhenBack(onCheck?: (inst: Pick<Instance, 'task' | 'key'>) => void) {
  const cb = useRef(onCheck)
  cb.current = onCheck
  useEffect(() => {
    if (!pending) return
    const p = pending
    clearTimeout(p.timer)
    pending = null
    // Pas d'annulation au démontage : la tâche doit être cochée quoi qu'il arrive.
    setTimeout(() => {
      cb.current?.(p.inst)
      doneFeedback()
      void completeInstance(p.inst)
    }, 380)
  }, [])
}

/**
 * Une ligne cochée reste à sa place le temps que le trait la barre, puis glisse en bas de son
 * groupe. `hold(id)` la garde en place ; `held` sert au tri.
 */
export function useHeld(ms = 850) {
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set())
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const hold = useCallback(
    (id: string) => {
      clearTimeout(timers.current.get(id))
      setHeld((s) => new Set(s).add(id))
      timers.current.set(
        id,
        setTimeout(() => {
          timers.current.delete(id)
          setHeld((s) => {
            const n = new Set(s)
            n.delete(id)
            return n
          })
        }, ms),
      )
    },
    [ms],
  )
  return { held, hold }
}

/** Pour le tri : une ligne gardée en place compte encore comme « à faire ». */
export const asPending = (held: ReadonlySet<string>) => (i: Instance): Instance =>
  held.has(i.id) ? { ...i, done: false, skipped: false, occ: i.occ && { ...i.occ, doneAt: undefined } } : i
