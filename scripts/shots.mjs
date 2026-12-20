// Captures d'écran de contrôle (téléphone clair et sombre, ordinateur), avec des données de démo.
// Usage : npm run build && npx vite preview --port 4173 &  puis  node scripts/shots.mjs
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const BASE = process.env.BASE ?? 'http://localhost:4173/'
const OUT = 'shots'
await mkdir(OUT, { recursive: true })

// --- Données de démo, calées sur le jour présent ------------------------------------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const now = new Date()
const day = (n) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)
  return iso(d)
}
const wd = ((now.getDay() + 6) % 7) + 1 // 1 = lundi
const monday = day(1 - wd)
const fromMonday = (n) => day(1 - wd + n)
const T = Date.now()
let seq = 0
const task = (title, categoryId, extra = {}) => ({
  id: `demo-${++seq}`,
  title,
  categoryId,
  reminders: [],
  subtasks: [],
  createdAt: T - 100000 + seq,
  updatedAt: 0,
  ...extra,
})
const subs = (...names) => names.map((text, i) => ({ id: `s${seq}-${i}`, text }))

const valise = task('Valise Léonard', 'cat-valises', {
  urgent: true,
  date: day(0),
  subtasks: subs('Doudou', 'Brosse à dents', 'Pyjama', 'Trois bodies', 'Gigoteuse', 'Biberon', 'Lait en poudre', 'Livre du soir', 'Chaussons'),
})
const linge = task('Laver le linge blanc', 'cat-lessive', { date: day(-16), repeat: { unit: 'week', every: 1, weekdays: [3] } })
const vaisselle = task('Vider le lave-vaisselle', 'cat-menage', { date: day(-30), repeat: { unit: 'day', every: 1 } })
const plantes = task('Arroser les plantes', 'cat-menage', { date: day(-12), repeat: { unit: 'day', every: 3, from: 'done' } })
const tasks = [
  linge,
  valise,
  task('Aspirateur salon', 'cat-menage', { date: day(0), time: '18:00', reminders: [{ before: 0 }] }),
  task('Étendre le linge', 'cat-lessive', { date: day(0) }),
  task('Ranger les jouets', 'cat-rangement', { date: day(0) }),
  plantes,
  vaisselle,
  task('Dentiste Léonard', 'cat-rendez-vous', { date: day(1), time: '10:30', reminders: [{ before: 60 }, { before: 1440 }] }),
  task('Changer les draps', 'cat-menage', { date: day(1), repeat: { unit: 'week', every: 2 } }),
  task('Repasser les chemises', 'cat-lessive', { date: day(2) }),
  task('Coiffeur', 'cat-rendez-vous', { date: day(4), time: '17:00', reminders: [{ before: 60 }] }),
  task('Valise de Noël', 'cat-valises', { date: day(5), subtasks: subs('Cadeaux', 'Manteaux', 'Chargeurs', 'Pyjamas', 'Trousse de toilette') }),
  task('Nettoyer le frigo', 'cat-menage', { date: day(9) }),
  task("Trier l'armoire de Léonard", 'cat-rangement'),
  task('Laver les rideaux', 'cat-lessive'),
]
const occ = (t, key, doneOn, extra = {}) => ({
  id: `${t.id}@${key}`,
  taskId: t.id,
  key,
  status: 'done',
  doneOn,
  doneAt: T - 1000 * (seq++),
  updatedAt: 0,
  ...extra,
})
const done = (title) => tasks.find((t) => t.title === title)
const occs = [
  occ(done('Étendre le linge'), 'once', day(0)),
  occ(done('Ranger les jouets'), 'once', day(0)),
  // Valise de Noël : 2 sous-tâches sur 5 déjà cochées, le rond est rempli à 40 %.
  (() => {
    const v = done('Valise de Noël')
    return occ(v, 'once', undefined, { status: undefined, doneAt: undefined, checked: v.subtasks.slice(0, 2).map((s) => s.id) })
  })(),
  occ(plantes, day(-3), day(0)),
  { id: `${valise.id}@once`, taskId: valise.id, key: 'once', checked: [valise.subtasks[0].id, valise.subtasks[1].id], updatedAt: 0 },
]
// La semaine : le lave-vaisselle tous les jours, et quelques tâches finies.
for (let i = 0; i < wd; i++) occs.push(occ(vaisselle, fromMonday(i), fromMonday(i)))
for (let i = 1; i < 30; i++) if (fromMonday(0) > day(-i)) occs.push(occ(vaisselle, day(-i), day(-i)))
const extraDone = [
  ['Laver le linge de couleur', 'cat-lessive', 0],
  ['Plier le linge', 'cat-lessive', 1],
  ['Salle de bain', 'cat-menage', 1],
  ['Sols de la cuisine', 'cat-menage', 2],
  ['Ranger le garage', 'cat-rangement', 3],
  ['Pédiatre', 'cat-rendez-vous', 1],
  ['Draps de Léonard', 'cat-lessive', 3],
  ['Poussière du salon', 'cat-menage', 3],
]
for (const [title, cat, n] of extraDone) {
  if (n >= wd) continue
  const t = task(title, cat, { date: fromMonday(n) })
  tasks.push(t)
  occs.push(occ(t, 'once', fromMonday(n)))
}
// Le linge blanc de la semaine passée est fait ; celui de cette semaine est en retard.
occs.push(occ(linge, fromMonday(-5), fromMonday(-5)))

async function seed(page) {
  await page.evaluate(
    ({ tasks, occs }) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('nest')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction(['tasks', 'occurrences'], 'readwrite')
          for (const t of tasks) tx.objectStore('tasks').put(t)
          for (const o of occs) tx.objectStore('occurrences').put(o)
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    { tasks, occs },
  )
}

// CHROME : un Chromium déjà installé, si Playwright n'a pas téléchargé le sien.
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function open(scheme, size = { width: 390, height: 844 }, mobile = true) {
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    colorScheme: scheme,
    locale: 'fr-FR',
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('ERREUR PAGE', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
  await page.goto(BASE)
  await wait(900)
  await seed(page)
  await page.reload()
  await wait(1200)
  return page
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` })
const go = async (page, hash, ms = 700) => {
  await page.evaluate((h) => (location.hash = h), hash)
  await wait(ms)
}

// --- Téléphone, clair -----------------------------------------------------------------
{
  const page = await open('light')
  await shot(page, '01-taches')
  await page.getByRole('button', { name: 'Ménage', exact: true }).click()
  await wait(500)
  await shot(page, '02-filtre-menage')
  await page.getByRole('button', { name: 'Toutes', exact: true }).click()
  await wait(300)

  await page.getByText('Valise Léonard', { exact: true }).first().click()
  await wait(800)
  await shot(page, '03-detail')
  await page.getByRole('button', { name: /^Cocher Pyjama/ }).click()
  await wait(700)
  await shot(page, '04-detail-coche')
  await page.getByRole('button', { name: /Tous les|Une seule fois/ }).click()
  await wait(600)
  await shot(page, '05-repeter')
  await page.getByRole('radio', { name: 'Personnaliser…' }).click()
  await wait(500)
  await shot(page, '06-repeter-perso')
  await page.keyboard.press('Escape')
  await wait(500)
  await page.getByRole('radio', { name: 'Une seule fois' }).click().catch(() => {})
  await page.keyboard.press('Escape')
  await wait(400)
  await page.getByRole('button', { name: /Rappels/ }).click()
  await wait(600)
  await shot(page, '07-rappels')
  await page.getByRole('listbox', { name: 'Jour du rappel' }).hover()
  await page.mouse.wheel(0, 45)
  await wait(1000)
  await page.getByRole('listbox', { name: 'Heure du rappel' }).hover()
  await page.mouse.wheel(0, 130)
  await wait(1000)
  await shot(page, '07b-rappels-roues')
  await page.getByRole('dialog').getByRole('button', { name: /^Ajouter/ }).click()
  await wait(800)
  await shot(page, '07c-rappels-ajoute')
  console.log('Rappels :', await page.getByRole('list', { name: 'Rappels prévus' }).innerText())
  await page.keyboard.press('Escape')
  await wait(400)
  await page.getByRole('button', { name: /^Date :/ }).click()
  await wait(600)
  await shot(page, '08-date')
  await page.keyboard.press('Escape')
  await wait(400)
  await page.getByRole('button', { name: /^Heure :/ }).click()
  await wait(700)
  await shot(page, '08b-heure')
  await page.getByRole('button', { name: /^Midi/ }).click()
  await wait(900)
  await shot(page, '08c-heure-midi')
  await page.getByRole('listbox', { name: 'Minutes' }).hover()
  await page.mouse.wheel(0, 130)
  await wait(1200)
  await shot(page, '08d-heure-roue')
  await page.keyboard.press('Escape')
  await wait(500)
  console.log('Ligne Heure :', await page.getByRole('button', { name: /^Heure :/ }).getAttribute('aria-label'))
  await shot(page, '08e-detail-heure')
  await page.getByRole('button', { name: 'Reporter' }).click()
  await wait(600)
  await shot(page, '09-reporter')
  await page.keyboard.press('Escape')
  await wait(400)

  // « C'est fait » : retour à la liste, la ligne se coche.
  await page.getByRole('button', { name: "C'est fait" }).click()
  await wait(300)
  await shot(page, '10-cest-fait')
  await wait(1400)
  await shot(page, '11-retour-liste')

  // Dernière tâche du jour : la fête.
  await page.getByRole('button', { name: /^Cocher Aspirateur salon/ }).click()
  await wait(250)
  await shot(page, '12-coche-en-cours')
  await wait(1700)
  await shot(page, '13-fete')
  await page.getByRole('button', { name: 'Merci' }).click()
  await wait(600)

  await page.locator('[data-tab="agenda"]:visible').click()
  await wait(800)
  await shot(page, '14-agenda')
  await page.getByRole('button', { name: new RegExp(`^${['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'][((wd + 4) % 7) + 1]}`) }).first().click()
  await wait(600)
  await shot(page, '15-agenda-jour')

  await go(page, '#/categories')
  await shot(page, '16-categories')
  await page.getByRole('button', { name: 'Modifier Valises' }).click()
  await wait(600)
  await shot(page, '17-categorie')
  await page.keyboard.press('Escape')
  await wait(400)

  await go(page, '#/reglages')
  await shot(page, '18-reglages')

  await go(page, `#/bilan/${monday}`, 300)
  await wait(900)
  await shot(page, '19-bilan-debut')
  await wait(3200)
  await shot(page, '20-bilan')
  await page.context().close()
}

// --- Téléphone, sombre ----------------------------------------------------------------
{
  const page = await open('dark')
  await shot(page, '21-sombre-taches')
  await page.getByText('Valise Léonard', { exact: true }).first().click()
  await wait(800)
  await shot(page, '22-sombre-detail')
  await go(page, '#/taches')
  await page.getByText('Étendre le linge', { exact: true }).first().click()
  await wait(700)
  await page.getByRole('button', { name: /^Heure :/ }).click()
  await wait(700)
  await shot(page, '22b-sombre-heure')
  await page.getByRole('button', { name: /^Dans 1 h/ }).click()
  await wait(900)
  await shot(page, '22c-sombre-heure-1h')
  await page.keyboard.press('Escape')
  await wait(500)
  console.log('Étendre le linge :', await page.getByRole('button', { name: /^Heure :/ }).getAttribute('aria-label'))
  await go(page, '#/agenda')
  await shot(page, '23-sombre-agenda')
  await page.context().close()
}

// --- Ordinateur -----------------------------------------------------------------------
{
  const page = await open('light', { width: 1280, height: 860 }, false)
  await shot(page, '24-ordi-taches')
  await go(page, '#/agenda')
  await shot(page, '25-ordi-agenda')
  await page.context().close()
}

await browser.close()
console.log('Captures dans', OUT)
