import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { motion } from 'motion/react'
import { Plus, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { CheckCircle, IconButton, SectionTitle, Strike, cx } from '../../components/ui'
import { addSubtask, moveSubtask, removeSubtask, renameSubtask, toggleSubtask } from '../../lib/actions'
import { tap } from '../../lib/feedback'
import type { Instance } from '../../lib/recurrence'
import type { Subtask } from '../../lib/types'

/**
 * La checklist d'une tâche. On coche pour cette fois ; on touche le texte pour le modifier ;
 * un appui long sur une ligne la déplace. À la dernière cochée, la tâche se coche toute seule.
 */
export function Subtasks({ inst, color, onAllChecked }: { inst: Instance; color: string; onAllChecked: (from: HTMLElement) => void }) {
  const { task } = inst
  const checked = new Set(inst.occ?.checked ?? [])
  const count = task.subtasks.filter((s) => checked.has(s.id)).length
  const total = task.subtasks.length
  const [editing, setEditing] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const addInput = useRef<HTMLInputElement>(null)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 320, tolerance: 8 } }),
  )
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    void moveSubtask(
      task,
      task.subtasks.findIndex((s) => s.id === e.active.id),
      task.subtasks.findIndex((s) => s.id === e.over!.id),
    )
  }

  const toggle = async (s: Subtask, el: HTMLElement) => {
    tap()
    const all = await toggleSubtask(inst, s.id)
    if (all && !checked.has(s.id) && !inst.done) onAllChecked(el)
  }

  const add = async () => {
    const t = draft.trim()
    if (!t) return
    setDraft('')
    await addSubtask(task, t)
    addInput.current?.focus()
  }

  return (
    <section className="mt-7">
      <div className="flex items-baseline justify-between gap-3">
        <SectionTitle>Sous-tâches</SectionTitle>
        {total > 0 && (
          <span className="text-[14px] text-ink-2 tabular-nums">
            {count} sur {total}
          </span>
        )}
      </div>
      {total > 0 && (
        <>
          <div className="mt-3 mb-1.5 h-1.5 overflow-hidden rounded-full bg-track">
            <motion.div
              className="h-full rounded-full"
              style={{ background: color }}
              initial={false}
              animate={{ width: `${(count / total) * 100}%` }}
              transition={{ type: 'spring', stiffness: 140, damping: 16 }}
            />
          </div>
          {task.repeat && <p className="mb-1 text-[13px] text-ink-2">Cochées pour cette fois : tout repart à zéro la fois suivante.</p>}
        </>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => tap()} onDragEnd={onEnd}>
        <SortableContext items={task.subtasks.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {task.subtasks.map((s) => (
            <Row key={s.id} id={s.id} disabled={editing === s.id}>
              <button
                type="button"
                aria-label={checked.has(s.id) ? `Décocher ${s.text}` : `Cocher ${s.text}`}
                aria-pressed={checked.has(s.id)}
                onClick={(e) => void toggle(s, e.currentTarget)}
                className="-m-2 grid shrink-0 place-items-center p-2 transition-transform active:scale-90"
              >
                <CheckCircle checked={checked.has(s.id)} size={24} color={color} />
              </button>
              {editing === s.id ? (
                <>
                  <input
                    autoFocus
                    defaultValue={s.text}
                    aria-label="Sous-tâche"
                    enterKeyHint="done"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                      if (e.key === 'Escape') setEditing(null)
                    }}
                    onBlur={(e) => {
                      setEditing(null)
                      if (e.target.value.trim() !== s.text) void renameSubtask(task, s.id, e.target.value)
                    }}
                    className="min-w-0 flex-1 rounded-xl bg-sunken px-3 py-2 text-[16px] outline-none focus:ring-2 focus:ring-accent/40"
                  />
                  <IconButton
                    label={`Supprimer ${s.text}`}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setEditing(null)
                      void removeSubtask(task, s.id)
                    }}
                  >
                    <X size={19} strokeWidth={2} />
                  </IconButton>
                </>
              ) : (
                <button type="button" onClick={() => setEditing(s.id)} className="min-w-0 flex-1 py-3 text-left text-[16px]">
                  <Strike on={checked.has(s.id)}>{s.text}</Strike>
                </button>
              )}
            </Row>
          ))}
        </SortableContext>
      </DndContext>

      {adding ? (
        <form
          className="flex min-h-[46px] items-center gap-[13px]"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <span className="grid size-6 shrink-0 place-items-center text-ink-3">
            <Plus size={18} strokeWidth={2} />
          </span>
          <input
            ref={addInput}
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft.trim()) void add()
              setAdding(false)
            }}
            onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
            placeholder="Doudou, brosse à dents…"
            aria-label="Nouvelle sous-tâche"
            enterKeyHint="next"
            className="min-w-0 flex-1 rounded-xl bg-sunken px-3 py-2 text-[16px] outline-none placeholder:text-ink-2 focus:ring-2 focus:ring-accent/40"
          />
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-0.5 flex min-h-[46px] items-center gap-[13px] text-[16px] text-ink-2 hover:text-ink"
        >
          <span className="grid size-6 place-items-center">
            <Plus size={20} strokeWidth={2} />
          </span>
          Ajouter une sous-tâche
        </button>
      )}
    </section>
  )
}

function Row({ id, disabled, children }: { id: string; disabled?: boolean; children: ReactNode }) {
  // Pas d'attributs de bouton sur la ligne : elle contient déjà deux boutons. On la déplace à la souris ou au doigt.
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx(
        'no-callout flex min-h-[46px] items-center gap-[13px] rounded-2xl bg-bg',
        isDragging && 'relative z-10 scale-[1.02] shadow-[0_8px_24px_rgba(43,36,30,0.14)]',
      )}
      {...listeners}
    >
      {children}
    </div>
  )
}
