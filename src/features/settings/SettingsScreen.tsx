import { App as NativeApp } from '@capacitor/app'
import { BellRing, ChartNoAxesColumn, ChevronRight, Download, LogOut, RefreshCw, Tags, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Header, useSyncStatus } from '../../components/Shell'
import { toast } from '../../components/toast'
import { Button, IconButton, Toggle, cx, iconProps } from '../../components/ui'
import { put } from '../../lib/data'
import { WEEKDAYS, capitalize } from '../../lib/dates'
import { coll } from '../../lib/db'
import { isNative } from '../../lib/native'
import { testReminder } from '../../lib/notifications'
import { setPref, usePrefs } from '../../lib/prefs'
import { goBack, navigate } from '../../lib/router'
import { signOut, syncAvailable, useAuth } from '../../lib/session'
import { resyncAll, syncState } from '../../lib/sync'
import { COLLECTIONS, type Collection } from '../../lib/types'
import { checkForUpdate, installNow, useUpdateState, type UpdateState } from '../../lib/updater'
import { ReminderAccessNote } from '../task/ReminderSheet'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-6 first:border-t-0">
      <h2 className="mb-3 font-display text-[20px] font-medium tracking-tight">{title}</h2>
      {children}
    </section>
  )
}

function Row({ children, end, id }: { children: ReactNode; end?: ReactNode; id?: string }) {
  return (
    <div className="flex min-h-12 items-center gap-4 py-1.5">
      <div id={id} className="min-w-0 flex-1 text-[16px]">
        {children}
      </div>
      {end}
    </div>
  )
}

function LinkRow({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-12 w-full items-center gap-3.5 py-1.5 text-left text-[16px]">
      <span className="text-ink-2">{icon}</span>
      <span className="flex-1">{children}</span>
      <ChevronRight size={18} strokeWidth={1.75} className="text-ink-3" />
    </button>
  )
}

const UPDATE_TEXT: Record<UpdateState['step'], string> = {
  idle: 'Nest cherche une nouvelle version à chaque ouverture.',
  checking: 'Recherche…',
  latest: 'Nest est à jour.',
  offline: 'Pas de réseau pour le moment.',
  failed: "La recherche n'a pas abouti.",
  downloading: 'Téléchargement de la nouvelle version…',
  ready: 'Une nouvelle version est prête.',
}

/** L'interface installée : la date de sa publication. */
const builtOn = new Date(__BUILD__ * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function UpdateRow() {
  const update = useUpdateState()
  const busy = update.step === 'checking' || update.step === 'downloading'
  return (
    <Row
      end={
        update.step === 'ready' ? (
          <Button variant="primary" onClick={() => void installNow()}>
            Installer
          </Button>
        ) : (
          <Button disabled={busy} onClick={() => void checkForUpdate(true)}>
            Vérifier
          </Button>
        )
      }
    >
      <span className={cx('text-[15px]', update.step === 'ready' ? 'text-ink' : 'text-ink-2')}>{UPDATE_TEXT[update.step]}</span>
    </Row>
  )
}

const timeInput =
  'h-11 rounded-xl bg-sunken px-3 text-[16px] tabular-nums outline-none focus:ring-2 focus:ring-accent/40'

const SYNC_TEXT = {
  off: 'Synchro arrêtée',
  idle: 'À jour',
  syncing: 'Synchronisation…',
  offline: 'Hors ligne : les changements partiront au retour du réseau',
  error: 'La synchro a échoué, nouvel essai bientôt',
}

export function SettingsScreen() {
  const auth = useAuth()
  const sync = useSyncStatus()
  const prefs = usePrefs()
  const [confirmOut, setConfirmOut] = useState(false)
  const [apk, setApk] = useState<string>()
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isNative) void NativeApp.getInfo().then((i) => setApk(i.version))
  }, [])

  const exportData = async () => {
    const data: Record<string, unknown> = { app: 'nest', version: 1, exportedAt: new Date().toISOString() }
    for (const c of COLLECTIONS) data[c] = await coll(c).filter((r) => !r.deleted).toArray()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `nest-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importData = async (f: File) => {
    try {
      const data = JSON.parse(await f.text())
      if (data.app !== 'nest') throw new Error()
      let n = 0
      for (const c of COLLECTIONS) {
        const rows = (data[c] ?? []) as never[]
        await put(c as Collection, ...rows)
        n += rows.length
      }
      toast(`${n} éléments importés`)
    } catch {
      toast("Ce fichier n'est pas une sauvegarde Nest")
    }
  }

  return (
    <div>
      <Header
        title="Réglages"
        settings={false}
        leading={
          <IconButton label="Retour" className="-ml-2.5 md:hidden" onClick={() => goBack('taches')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
          </IconButton>
        }
      />
      <main className="mx-auto max-w-2xl px-5 pb-[calc(var(--bottom)+40px)] md:px-8">
        <Section title="Compte">
          {auth.status === 'signedIn' ? (
            <>
              <Row>
                <div className="text-ink-2">Compte</div>
                <div className="truncate">{auth.email}</div>
              </Row>
              <Row
                end={
                  <Button variant="ghost" icon={<RefreshCw size={17} strokeWidth={1.75} />} onClick={() => void resyncAll()}>
                    Resynchroniser
                  </Button>
                }
              >
                <div className="text-ink-2">{SYNC_TEXT[sync]}</div>
                {sync === 'error' && <div className="text-[13px] text-ink-2">{syncState.error()}</div>}
              </Row>
              {confirmOut ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="flex-1 text-[15px] text-ink-2">Tes tâches resteront dans ton compte, pas sur cet appareil.</span>
                  <Button variant="ghost" onClick={() => setConfirmOut(false)}>
                    Annuler
                  </Button>
                  <Button variant="primary" onClick={() => void signOut()}>
                    Se déconnecter
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" className="-ml-4" icon={<LogOut {...iconProps} />} onClick={() => setConfirmOut(true)}>
                  Se déconnecter
                </Button>
              )}
            </>
          ) : (
            <>
              <p className="text-[15px] leading-relaxed text-ink-2">
                {syncAvailable
                  ? 'Tes tâches sont seulement sur cet appareil. Avec un compte, elles sont sauvegardées et se retrouvent sur ton ordinateur.'
                  : "La sauvegarde en ligne n'est pas encore configurée : tes tâches restent sur cet appareil."}
              </p>
              {syncAvailable && (
                <Button variant="primary" className="mt-4" onClick={() => navigate('compte')}>
                  Créer un compte ou se connecter
                </Button>
              )}
            </>
          )}
        </Section>

        <Section title="Rappels">
          <ReminderAccessNote className="mb-3" />
          <p className="mb-1 text-[15px] leading-relaxed text-ink-2">Pour les tâches sans heure précise :</p>
          <Row
            id="matin"
            end={
              <input type="time" aria-labelledby="matin" value={prefs.morning} onChange={(e) => e.target.value && setPref('morning', e.target.value)} className={timeInput} />
            }
          >
            Le matin même, à
          </Row>
          <Row
            id="veille"
            end={
              <input type="time" aria-labelledby="veille" value={prefs.evening} onChange={(e) => e.target.value && setPref('evening', e.target.value)} className={timeInput} />
            }
          >
            La veille, à
          </Row>
          {isNative && (
            <>
              <Button
                className="mt-3"
                icon={<BellRing size={17} strokeWidth={1.75} />}
                onClick={async () => {
                  if (await testReminder()) toast('Un rappel d’essai arrive dans 5 secondes')
                  else toast('Les notifications sont refusées')
                }}
              >
                Tester un rappel
              </Button>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-2">
                Un rappel en retard ? Dans les réglages du téléphone : Applications, Nest, Batterie, puis « Non optimisée » (ou « Sans restriction »).
              </p>
            </>
          )}
        </Section>

        <Section title="Bilan de la semaine">
          <Row id="bilan-on" end={<Toggle labelledBy="bilan-on" on={prefs.reviewOn} onChange={(v) => setPref('reviewOn', v)} />}>
            Une notification pour le voir
          </Row>
          <div className={cx('transition-opacity', !prefs.reviewOn && 'pointer-events-none opacity-40')}>
            <Row
              id="bilan-jour"
              end={
                <div className="flex items-center gap-2">
                  <select
                    aria-labelledby="bilan-jour"
                    value={prefs.reviewDay}
                    onChange={(e) => setPref('reviewDay', Number(e.target.value))}
                    className="h-11 rounded-xl bg-sunken px-3 text-[16px] outline-none focus:ring-2 focus:ring-accent/40"
                  >
                    {WEEKDAYS.map((w, i) => (
                      <option key={w} value={i + 1}>
                        {capitalize(w)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    aria-label="Heure du bilan"
                    value={prefs.reviewTime}
                    onChange={(e) => e.target.value && setPref('reviewTime', e.target.value)}
                    className={timeInput}
                  />
                </div>
              }
            >
              Le
            </Row>
          </div>
          <LinkRow icon={<ChartNoAxesColumn {...iconProps} />} onClick={() => navigate('bilan')}>
            Voir le bilan
          </LinkRow>
        </Section>

        <Section title="Catégories">
          <LinkRow icon={<Tags {...iconProps} />} onClick={() => navigate('categories')}>
            Gérer les catégories
          </LinkRow>
        </Section>

        <Section title="Vibrations">
          <Row id="vibrations" end={<Toggle labelledBy="vibrations" on={prefs.vibration} onChange={(v) => setPref('vibration', v)} />}>
            Vibrer quand je coche
          </Row>
        </Section>

        {!isNative && (
          <Section title="Sauvegarde">
            <p className="mb-3 text-[15px] text-ink-2">Un fichier avec toutes tes tâches et catégories.</p>
            <div className="flex flex-wrap gap-2">
              <Button icon={<Download size={17} strokeWidth={1.75} />} onClick={() => void exportData()}>
                Exporter
              </Button>
              <Button icon={<Upload size={17} strokeWidth={1.75} />} onClick={() => file.current?.click()}>
                Importer
              </Button>
              <input
                ref={file}
                type="file"
                accept="application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void importData(f)
                }}
              />
            </div>
          </Section>
        )}
        {isNative && (
          <Section title="Mise à jour">
            <UpdateRow />
          </Section>
        )}
        <p className="pt-2 text-center text-[13px] text-ink-2">
          Nest, version du {builtOn}
          {apk ? ` · app ${apk}` : ''}
        </p>
      </main>
    </div>
  )
}
