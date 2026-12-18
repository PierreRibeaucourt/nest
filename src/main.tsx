import './index.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchKeyboard } from './lib/hooks'
import { initNotifications } from './lib/notifications'
import { initSession } from './lib/session'
import { initUpdater } from './lib/updater'

// En premier : une nouvelle version signale qu'elle a démarré, même si la suite échoue.
initUpdater()
watchKeyboard()
void initSession()
void initNotifications()

createRoot(document.getElementById('root')!).render(<App />)
