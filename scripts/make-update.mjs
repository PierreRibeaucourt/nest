// Prépare la mise à jour sans réinstaller l'APK (voir src/lib/updater.ts) :
// un zip de dist/ et update.json, publiés avec le site sur GitHub Pages.
import { zipSync } from 'fflate'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const { build, native } = JSON.parse(await readFile(join(dist, 'build.json'), 'utf8'))
const APK = process.env.NEST_APK_URL ?? 'https://github.com/PierreRibeaucourt/nest/releases/latest/download/nest.apk'

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) yield* walk(p)
    else yield p
  }
}

const files = {}
for await (const p of walk(dist)) {
  const rel = relative(dist, p).replaceAll('\\', '/')
  // Ni les anciens paquets, ni ce qui ne sert qu'au site.
  if (rel === 'update.json' || /^bundle-.*\.zip$/.test(rel)) continue
  files[rel] = new Uint8Array(await readFile(p))
}
const zip = zipSync(files, { level: 9 })
const name = `bundle-${build}.zip`
await writeFile(join(dist, name), zip)
await writeFile(join(dist, 'update.json'), JSON.stringify({ build, url: name, native, apk: APK }, null, 2))
console.log(`${name} : ${Object.keys(files).length} fichiers, ${(zip.length / 1024).toFixed(0)} Ko · native ${native}`)
