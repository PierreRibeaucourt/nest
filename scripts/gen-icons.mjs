// Génère les icônes de l'app Android à partir de public/*.svg :
// lanceur (carré arrondi, rond, adaptatif), petite icône des notifications, écrans de démarrage.
import sharp from 'sharp'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const res = root('android/app/src/main/res')
if (!existsSync(res)) {
  console.log("Pas de projet Android : lance d'abord npx cap add android")
  process.exit(0)
}

const icon = await readFile(root('public/icon.svg'), 'utf8')
const rounded = await readFile(root('public/favicon.svg'))
const notification = await readFile(root('public/notification.svg'))
// Le dessin seul, sans le fond : la couche du dessus de l'icône adaptative.
const foreground = Buffer.from(icon.replace(/<rect[^>]*\/>/, ''))
const circle = (s) => Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}"/></svg>`)

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }

for (const [d, k] of Object.entries(DENSITIES)) {
  const launcher = Math.round(48 * k)
  const fg = Math.round(108 * k)
  const dir = `${res}/mipmap-${d}`
  await sharp(rounded).resize(launcher, launcher).png().toFile(`${dir}/ic_launcher.png`)
  await sharp(Buffer.from(icon))
    .resize(launcher, launcher)
    .composite([{ input: circle(launcher), blend: 'dest-in' }])
    .png()
    .toFile(`${dir}/ic_launcher_round.png`)
  await sharp(foreground).resize(fg, fg).png().toFile(`${dir}/ic_launcher_foreground.png`)

  const stat = Math.round(24 * k)
  await mkdir(`${res}/drawable-${d}`, { recursive: true })
  await sharp(notification).resize(stat, stat).png().toFile(`${res}/drawable-${d}/ic_stat_nest.png`)
}

await writeFile(
  `${res}/values/ic_launcher_background.xml`,
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#7A3F5E</color>\n</resources>\n',
)

// Écrans de démarrage : fond crème, l'icône au centre, aux tailles du modèle de Capacitor.
for (const dir of (await readdir(res)).filter((d) => d.startsWith('drawable'))) {
  const file = `${res}/${dir}/splash.png`
  if (!existsSync(file)) continue
  const { width, height } = await sharp(file).metadata()
  const s = Math.round(Math.min(width, height) * 0.26)
  const logo = await sharp(rounded).resize(s, s).png().toBuffer()
  await sharp({ create: { width, height, channels: 4, background: '#f7f1e8' } })
    .composite([{ input: logo, gravity: 'center' }])
    .png()
    .toFile(`${file}.tmp`)
  await rename(`${file}.tmp`, file)
}

console.log('Icônes Android générées')
