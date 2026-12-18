import { motion } from 'motion/react'
import { Check, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { SubHeader } from '../../components/Shell'
import { SortableRows } from '../../components/SortableRows'
import { toast } from '../../components/toast'
import { Button, Chip, Input, Label } from '../../components/ui'
import { createCategory, deleteCategory, reorderCategories, updateCategory } from '../../lib/actions'
import { tap } from '../../lib/feedback'
import { useData } from '../../lib/hooks'
import { PALETTE, catColor, catSoft } from '../../lib/palette'
import { goBack } from '../../lib/router'
import { tasksCount } from '../../lib/texts'
import type { Category, ColorKey } from '../../lib/types'

/** La couleur la moins utilisée, pour une nouvelle catégorie. */
function freeColor(cats: Category[]): ColorKey {
  const used = new Map<ColorKey, number>()
  for (const c of cats) used.set(c.color, (used.get(c.color) ?? 0) + 1)
  return [...PALETTE].sort((a, b) => (used.get(a.key) ?? 0) - (used.get(b.key) ?? 0))[0].key
}

function EditSheet({ cat, cats, count, open, onClose }: { cat?: Category; cats: Category[]; count: number; open: boolean; onClose: () => void }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<ColorKey>('bleu')
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (!open) return
    setName(cat?.name ?? '')
    setColor(cat?.color ?? freeColor(cats))
    setConfirm(false)
  }, [open, cat, cats])

  const save = async () => {
    const n = name.trim()
    if (!n) return
    tap()
    if (cat) await updateCategory(cat, { name: n, color })
    else await createCategory(n, color)
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={cat ? 'Modifier la catégorie' : 'Nouvelle catégorie'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="mt-2">
          <Label htmlFor="cat-name">Nom</Label>
          <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Par exemple : Jardin" autoComplete="off" enterKeyHint="done" />
        </div>
        <div className="mt-[18px]">
          <div className="mb-2.5 px-1 text-[13px] font-medium text-ink-2">Couleur</div>
          <div className="grid grid-cols-5 justify-items-center gap-3">
            {PALETTE.map((p) => {
              const on = p.key === color
              return (
                <motion.button
                  key={p.key}
                  type="button"
                  aria-label={p.name}
                  aria-pressed={on}
                  whileTap={{ scale: 0.88 }}
                  onClick={() => {
                    tap()
                    setColor(p.key)
                  }}
                  className="grid size-[46px] place-items-center rounded-full transition-shadow"
                  style={{
                    background: catColor(p.key),
                    boxShadow: on ? `0 0 0 3px var(--surface), 0 0 0 5.5px ${catColor(p.key)}` : undefined,
                  }}
                >
                  {on && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }}>
                      <Check size={22} strokeWidth={3} color="#fff" />
                    </motion.span>
                  )}
                </motion.button>
              )
            })}
          </div>
        </div>
        <div className="mt-5 flex items-center gap-2.5">
          <span className="text-[13px] font-medium text-ink-2">Aperçu</span>
          <Chip color={catColor(color)} soft={catSoft(color)} on onClick={() => {}} className="pointer-events-none h-[34px]">
            {name.trim() || 'Nom'}
          </Chip>
        </div>

        {confirm ? (
          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-3.5 text-[15px] leading-[1.45]">
              Supprimer « {cat?.name} » ?{' '}
              {count ? `${count > 1 ? `Ses ${count} tâches resteront` : 'Sa tâche restera'}, sans catégorie.` : ''}
            </p>
            <div className="flex gap-2.5">
              <Button size="lg" className="flex-1" onClick={() => setConfirm(false)}>
                Annuler
              </Button>
              <Button
                size="lg"
                className="flex-1 bg-urgent font-semibold text-white"
                onClick={async () => {
                  if (!cat) return
                  await deleteCategory(cat)
                  onClose()
                  toast('Catégorie supprimée')
                }}
              >
                Supprimer
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Button type="submit" variant="primary" size="lg" className="mt-[22px] w-full" disabled={!name.trim()}>
              Enregistrer
            </Button>
            {cat && (
              <Button variant="danger" className="mt-2 h-[46px] w-full text-[16px]" onClick={() => setConfirm(true)}>
                Supprimer la catégorie
              </Button>
            )}
          </>
        )}
      </form>
    </Sheet>
  )
}

export function CategoriesScreen() {
  const data = useData()
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  if (!data) return null
  const cats = data.categories
  const counts = new Map<string, number>()
  for (const t of data.tasks) if (t.categoryId) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1)
  const cat = editing && editing !== 'new' ? editing : undefined

  return (
    <div className="pb-[calc(var(--bottom)+32px)]">
      <SubHeader onBack={() => goBack('taches')} backLabel="Retour" />
      <main className="mx-auto max-w-2xl px-5 md:px-8">
        <h1 className="mb-4 ml-1 font-display text-[34px] leading-[1.15] font-medium tracking-[-0.02em]">Catégories</h1>
        <div className="border-t border-line">
          <SortableRows
            items={cats}
            onMove={(from, to) => {
              const list = [...cats]
              const [c] = list.splice(from, 1)
              list.splice(to, 0, c)
              void reorderCategories(list)
            }}
          >
            {(c) => (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => setEditing(c)}
                aria-label={`Modifier ${c.name}`}
                className="flex h-16 w-full items-center gap-3.5 border-b border-line pr-1 pl-1.5 text-left"
              >
                <span className="size-[26px] shrink-0 rounded-full" style={{ background: catColor(c.color) }} />
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="truncate text-[17px]">{c.name}</span>
                  <span className="text-[13px] text-ink-2">{tasksCount(counts.get(c.id) ?? 0)}</span>
                </span>
                <ChevronRight size={20} strokeWidth={1.75} className="text-ink-3" />
              </motion.button>
            )}
          </SortableRows>
        </div>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="mt-1.5 flex h-14 items-center gap-3.5 pl-1 text-[16px] font-semibold text-accent"
        >
          <span className="grid w-[54px] place-items-center">
            <Plus size={22} strokeWidth={2} />
          </span>
          Nouvelle catégorie
        </button>
        <p className="mx-1 mt-3.5 text-[14px] leading-[1.45] text-ink-2">
          Fais glisser une catégorie par sa poignée pour la déplacer. Leur ordre est celui du slider.
        </p>
      </main>
      <EditSheet cat={cat} cats={cats} count={cat ? (counts.get(cat.id) ?? 0) : 0} open={editing !== null} onClose={() => setEditing(null)} />
    </div>
  )
}
