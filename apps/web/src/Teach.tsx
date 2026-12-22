import { useEffect, useRef, useState } from 'react'
import { GraduationCap, Pencil, Trash2, X } from 'lucide-react'
import { name, type Lesson, type Query } from '../../../packages/contracts/src/index.js'
import { sameLesson } from '../../../packages/contracts/src/memory.js'
import { keyOf, write } from './client'

const route = (q: Query) =>
  [name(q.from), q.fromDetail].filter(Boolean).join(' · ') +
  ' → ' +
  [name(q.to), q.toDetail].filter(Boolean).join(' · ')

type Props = {
  q: Query
  lessons: Lesson[]
  close: () => void
  change: (next: Lesson[], saved?: Lesson) => void
}

export function Teach({ q, lessons, close, change }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const current = lessons.find((x) => sameLesson(x, q))
  const [draft, setDraft] = useState<Lesson>(current ?? { ...q, translation: '', useWithAI: false })
  const [error, setError] = useState('')
  const existing = lessons.find((x) => sameLesson(x, draft))
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    if (q.text.trim()) input.current?.focus()
    return () => element.close()
  }, [])
  function persist(next: Lesson[], saved?: Lesson) {
    if (!write('lessons', next)) {
      setError('Não foi possível salvar. Verifique o espaço e as permissões do navegador.')
      return
    }
    setError('')
    change(next, saved)
  }
  function save() {
    const item = { ...draft, text: draft.text.trim(), translation: draft.translation.trim() }
    if (!item.text || !item.translation) return
    if (!existing && lessons.length >= 100) {
      setError('Você já tem 100 traduções. Remova uma antes de adicionar outra.')
      return
    }
    persist([item, ...lessons.filter((x) => x !== existing)], item)
  }
  return (
    <dialog className="teach" ref={dialog} aria-labelledby="teach-title" onCancel={close}>
      <div className="heading">
        <h2 id="teach-title">
          <GraduationCap size={22} /> Ensinar tradução
        </h2>
        <button className="icon" onClick={close} aria-label="Fechar">
          <X />
        </button>
      </div>
      <p className="route">{route(draft)}</p>
      <p>A tradução fica neste navegador e tem prioridade para esta combinação de regiões.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label>
          Como se fala na origem
          <textarea
            required
            rows={2}
            maxLength={500}
            placeholder="Pega o TRI"
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          />
        </label>
        <label>
          Como se fala no destino
          <textarea
            ref={input}
            required
            rows={2}
            maxLength={500}
            placeholder="Pega o Bilhete Único"
            value={draft.translation}
            onChange={(e) => setDraft({ ...draft, translation: e.target.value })}
          />
        </label>
        <label className="consent">
          <input
            type="checkbox"
            checked={draft.useWithAI}
            onChange={(e) => setDraft({ ...draft, useWithAI: e.target.checked })}
          />
          <span>
            Usar como exemplo em frases maiores
            <small>
              Ao traduzir uma frase com essa expressão, o exemplo pode ser enviado à IA. Evite dados
              pessoais.
            </small>
          </span>
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="link" onClick={close}>
            Cancelar
          </button>
          <button
            type="submit"
            className="primary"
            disabled={!draft.text.trim() || !draft.translation.trim()}
          >
            {existing ? 'Atualizar tradução' : 'Salvar tradução'}
          </button>
        </div>
      </form>
      {lessons.length > 0 && (
        <details>
          <summary>Minhas traduções ({lessons.length})</summary>
          {lessons.map((item) => (
            <div className="lesson" key={keyOf(item)}>
              <div>
                <small>{route(item)}</small>
                <b>{item.text}</b>
                <p>{item.translation}</p>
              </div>
              <button
                className="icon"
                aria-label={'Editar ' + item.text}
                onClick={() => {
                  setDraft(item)
                  setError('')
                  input.current?.focus()
                  dialog.current?.scrollTo(0, 0)
                }}
              >
                <Pencil />
              </button>
              <button
                className="icon"
                aria-label={'Excluir ' + item.text}
                onClick={() => {
                  if (!confirm('Excluir a tradução de “' + item.text + '” deste navegador?')) return
                  persist(lessons.filter((x) => x !== item))
                  if (sameLesson(draft, item))
                    setDraft({ ...draft, translation: '', useWithAI: false })
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </details>
      )}
    </dialog>
  )
}
