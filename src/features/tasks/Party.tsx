import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/ui'

const TITLES = ['Journée bouclée !', 'Tout est fait !', "Et voilà, c'est fini !", 'Bravo, rien ne dépasse !']
const NOTES = ['Le reste peut attendre demain.', 'Tu peux souffler.', 'Le nid est en ordre.', 'Profite de ta soirée.']

/** Le mot de fin de journée, au centre, après la gerbe de confettis. */
export function DayParty({ open, count, seed, onClose }: { open: boolean; count: number; seed: number; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => button.current?.focus(), 400)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const title = TITLES[seed % TITLES.length]
  const note = NOTES[(seed >> 2) % NOTES.length]
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[65] grid place-items-center bg-[#2b241e]/30 px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fete-titre"
            onClick={(e) => e.stopPropagation()}
            initial={{ scale: 0.6, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18 }}
            className="w-[300px] rounded-[28px] bg-surface px-6 pt-8 pb-6 text-center shadow-[0_20px_60px_rgba(43,36,30,0.25)]"
          >
            <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden className="mx-auto">
              <motion.circle
                cx="42"
                cy="42"
                r="36"
                fill="var(--accent)"
                initial={{ scale: 0.4 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 12, delay: 0.05 }}
                style={{ transformOrigin: '42px 42px' }}
              />
              <motion.path
                d="M28 43 l10 10 l19 -21"
                fill="none"
                stroke="var(--accent-ink)"
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.35, delay: 0.25, ease: 'easeOut' }}
              />
            </svg>
            <h2 id="fete-titre" className="mt-4 mb-1.5 font-display text-[28px] font-medium tracking-[-0.01em]">
              {title}
            </h2>
            <p className="mb-[22px] text-[16px] leading-[1.45] text-ink-2">
              {count} tâche{count > 1 ? 's' : ''} sur {count}. {note}
            </p>
            <Button ref={button} variant="primary" className="h-[50px] w-full text-[16px]" onClick={onClose}>
              Merci
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
