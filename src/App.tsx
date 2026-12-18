import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect } from 'react'
import { ReminderSetup } from './components/ReminderSetup'
import { NewApkBanner, SideNav, TabBar } from './components/Shell'
import { Toaster } from './components/toast'
import { AgendaScreen } from './features/agenda/AgendaScreen'
import { AuthScreen } from './features/auth/AuthScreen'
import { CategoriesScreen } from './features/categories/CategoriesScreen'
import { ReviewScreen } from './features/review/ReviewScreen'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { TaskScreen } from './features/task/TaskScreen'
import { TasksScreen } from './features/tasks/TasksScreen'
import { ensureDefaults } from './lib/actions'
import { applyScroll, useRoute, type Route } from './lib/router'
import { useAuth } from './lib/session'
import { onPulled } from './lib/sync'

function screenFor(route: Route) {
  const [first, second] = route.path
  switch (first) {
    case 'agenda':
      return <AgendaScreen />
    case 'tache':
      return second ? <TaskScreen key={second} id={second} query={route.query} /> : <TasksScreen />
    case 'categories':
      return <CategoriesScreen />
    case 'reglages':
      return <SettingsScreen />
    case 'bilan':
      return <ReviewScreen key={second ?? 'courante'} week={second} />
    default:
      return <TasksScreen />
  }
}

export function App() {
  const auth = useAuth()
  const route = useRoute()
  useLayoutEffect(applyScroll, [route.key])

  useEffect(() => {
    if (auth.status === 'local' || auth.status === 'signedIn') void ensureDefaults()
  }, [auth.status])
  useEffect(() => onPulled(() => void ensureDefaults()), [])

  if (auth.status === 'loading') return null
  if (auth.status === 'signedOut' || route.path[0] === 'compte') return <AuthScreen />

  // Le détail d'une tâche a ses propres boutons en bas ; le bilan prend tout l'écran.
  const bare = route.path[0] === 'tache' || route.path[0] === 'bilan'
  return (
    <div className="min-h-dvh md:flex">
      <SideNav />
      <div className="min-w-0 flex-1">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={route.path.slice(0, 2).join('/') || 'taches'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            {screenFor(route)}
          </motion.div>
        </AnimatePresence>
      </div>
      {!bare && <TabBar />}
      <Toaster />
      <NewApkBanner />
      <ReminderSetup />
    </div>
  )
}
