import './index.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchKeyboard } from './lib/hooks'
import { initNotifications } from './lib/notifications'
import { initSession } from './lib/session'
import { initUpdater } from './lib/updater'

watchKeyboard()
void initSession()
void initNotifications()
initUpdater()

createRoot(document.getElementById('root')!).render(<App />)
