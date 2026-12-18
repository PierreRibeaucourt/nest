import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, CloudOff, Download, ListChecks, Settings, X } from 'lucide-react'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { navigate, openTab, tabOf, useRoute, type Tab } from '../lib/router'
import { syncState } from '../lib/sync'
import { useNewApk } from '../lib/updater'
import { IconButton, cx, iconProps } from './ui'

const TABS: { tab: Tab; label: string; Icon: typeof ListChecks }[] = [
  { tab: 'taches', label: 'Tâches', Icon: ListChecks },
  { tab: 'agenda', label: 'Agenda', Icon: CalendarDays },
]

export function useSyncStatus() {
  return useSyncExternalStore(syncState.subscribe, syncState.get)
}

/** Icône discrète, seulement quand la synchro ne se fait pas. */
export function SyncIndicator() {
  const s = useSyncStatus()
  if (s !== 'offline' && s !== 'error') return null
  return (
    <IconButton label={s === 'offline' ? 'Hors ligne' : 'Synchro en échec'} onClick={() => navigate('reglages')}>
      <CloudOff {...iconProps} className={s === 'error' ? 'text-urgent' : 'text-ink-3'} />
    </IconButton>
  )
}

/** En-tête de page : grand titre à gauche, actions à droite, et ce qu'on veut dessous. */
export function Header({
  title,
  actions,
  leading,
  below,
  wide = false,
  settings = true,
  sticky = true,
}: {
  title: ReactNode
  actions?: ReactNode
  leading?: ReactNode
  below?: ReactNode
  wide?: boolean
  /** Raccourci vers les réglages sur téléphone (pas sur la page Réglages elle-même). */
  settings?: boolean
  sticky?: boolean
}) {
  return (
    <header className={cx('pt-safe z-20 bg-bg/90 backdrop-blur-md', sticky && 'sticky top-0')}>
      <div className={cx('mx-auto flex items-center gap-1 px-5 pt-4 md:pt-8', wide ? 'max-w-5xl md:px-8' : 'max-w-2xl md:px-8')}>
        {leading}
        <h1 className="min-w-0 flex-1 truncate font-display text-[34px] font-medium leading-[1.15] tracking-[-0.02em]">{title}</h1>
        <div className="-mr-2.5 flex items-center">
          {actions}
          <SyncIndicator />
          {settings && (
            <IconButton label="Réglages" onClick={() => navigate('reglages')} className="md:hidden">
              <Settings size={22} strokeWidth={1.75} />
            </IconButton>
          )}
        </div>
      </div>
      {below}
    </header>
  )
}

/** En-tête d'un écran secondaire : bouton retour, titre facultatif, actions. */
export function SubHeader({ onBack, backLabel, title, actions }: { onBack: () => void; backLabel: string; title?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="pt-safe sticky top-0 z-20 bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center gap-1 px-2.5 pt-3 pb-1 md:px-6 md:pt-6">
        <IconButton label={backLabel} onClick={onBack} className="text-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
        </IconButton>
        <div className="min-w-0 flex-1 truncate text-[17px] font-semibold">{title}</div>
        <div className="flex items-center">{actions}</div>
      </div>
    </header>
  )
}

export function TabBar() {
  const route = useRoute()
  const active = tabOf(route)
  return (
    <nav className="tabbar pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-md">
        {TABS.map(({ tab, label, Icon }) => {
          const on = active === tab
          return (
            <button
              key={tab}
              type="button"
              data-tab={tab}
              aria-current={on ? 'page' : undefined}
              onClick={() => openTab(tab)}
              className={cx('flex h-16 flex-1 flex-col items-center justify-center gap-0.5', on ? 'text-ink' : 'text-ink-2')}
            >
              <span className="relative grid h-[30px] w-14 place-items-center">
                {on && (
                  <motion.span
                    layoutId="tab-pill"
                    className="absolute inset-0 rounded-full bg-accent-soft"
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                  />
                )}
                <Icon size={21} strokeWidth={on ? 2 : 1.75} className={cx('relative', on && 'text-accent')} />
              </span>
              <span className={cx('text-[12px]', on ? 'font-semibold' : 'font-medium')}>{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function SideNav() {
  const route = useRoute()
  const active = tabOf(route)
  const onSettings = route.path[0] === 'reglages'
  const item = (on: boolean) =>
    cx(
      'relative flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-medium transition-colors',
      on ? 'text-ink' : 'text-ink-2 hover:text-ink',
    )
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line px-4 py-8 md:flex">
      <div className="px-4 pb-8 font-display text-[28px] font-medium tracking-tight">Nest</div>
      <nav className="flex flex-col gap-1">
        {TABS.map(({ tab, label, Icon }) => {
          const on = active === tab
          return (
            <button key={tab} type="button" data-tab={tab} onClick={() => openTab(tab)} className={item(on)}>
              {on && (
                <motion.span
                  layoutId="side-pill"
                  className="absolute inset-0 rounded-full bg-accent-soft"
                  transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                />
              )}
              <Icon size={20} strokeWidth={1.75} className={cx('relative', on && 'text-accent')} />
              <span className="relative">{label}</span>
            </button>
          )
        })}
      </nav>
      <div className="mt-auto">
        <button type="button" onClick={() => navigate('reglages')} className={item(onSettings)}>
          {onSettings && <span className="absolute inset-0 rounded-full bg-accent-soft" />}
          <Settings size={20} strokeWidth={1.75} className={cx('relative', onSettings && 'text-accent')} />
          <span className="relative">Réglages</span>
        </button>
      </div>
    </aside>
  )
}

/** Page vide ou d'attente, centrée et sobre. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-16 text-center">
      <div className="font-display text-[22px] font-medium tracking-tight">{title}</div>
      {children && <div className="mt-2 text-[15px] leading-relaxed text-ink-2">{children}</div>}
    </div>
  )
}

/** Nouvel APK à installer (la partie native a changé) : un bandeau discret, qu'on peut fermer. */
export function NewApkBanner() {
  const url = useNewApk()
  const [closed, setClosed] = useState(false)
  return (
    <AnimatePresence>
      {url && !closed && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          className="fixed inset-x-3 bottom-[calc(var(--bottom)+var(--dock)+12px)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-3xl bg-ink py-2.5 pr-2 pl-5 text-bg shadow-lg"
        >
          <span className="min-w-0 flex-1 text-[14px] leading-snug">Une nouvelle version de Nest est à installer.</span>
          <a
            href={url}
            target="_blank"
            rel="noopener"
            className="flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[14px] font-semibold text-accent-ink"
          >
            <Download size={17} strokeWidth={2} />
            Télécharger
          </a>
          <button type="button" aria-label="Plus tard" onClick={() => setClosed(true)} className="grid size-10 place-items-center rounded-full hover:bg-white/10">
            <X size={18} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
