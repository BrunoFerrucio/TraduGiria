import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, LoaderCircle, MessageSquarePlus, X } from 'lucide-react'
import { states } from '../../../packages/contracts/src/index.js'
import { api } from './client'

export type Draft = { term: string; uf: string; current?: string }

// Envia uma gíria nova ou uma correção. Quem envia só precisa saber que será avaliada.
export function Suggest({ draft, close }: { draft: Draft; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [term, setTerm] = useState(draft.term)
  const [uf, setUf] = useState(draft.uf || 'BR')
  const [equivalent, setEquivalent] = useState('')
  const [example, setExample] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'form' | 'busy' | 'sent'>('form')
  const fix = draft.current !== undefined
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  async function send(e: FormEvent) {
    e.preventDefault()
    setStep('busy')
    setError('')
    try {
      await api('suggestions', { term, uf, equivalent, example, note }, AbortSignal.timeout(20000))
      setStep('sent')
    } catch (problem) {
      setError(
        problem instanceof TypeError || (problem as Error).name === 'TimeoutError'
          ? 'Sem conexão. Verifique a rede e envie de novo.'
          : (problem as Error).message,
      )
      setStep('form')
    }
  }
  return (
    <dialog className="teach suggest" ref={dialog} aria-labelledby="suggest-title" onCancel={close}>
      <div className="heading">
        <h2 id="suggest-title">
          <MessageSquarePlus size={22} />
          {step === 'sent' ? 'Sugestão enviada' : fix ? 'Sugerir correção' : 'Sugerir gíria'}
        </h2>
        <button className="icon" onClick={close} aria-label="Fechar">
          <X />
        </button>
      </div>
      {step === 'sent' ? (
        <div role="status">
          <p>Obrigado! Ela será avaliada antes de aparecer no site.</p>
          <div className="actions">
            <button className="primary" autoFocus onClick={close}>
              <Check /> Pronto
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={send}>
          {fix && (
            <p className="route">
              Hoje: {draft.term} → {draft.current}
            </p>
          )}
          <div className="pair">
            <label>
              Gíria
              <input
                required
                maxLength={80}
                autoFocus={!draft.term}
                placeholder="Ex.: Pechada"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </label>
            <label>
              De onde é
              <select value={uf} onChange={(e) => setUf(e.target.value)}>
                <option value="BR">Não sei ou Brasil todo</option>
                {states.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            O que significa
            <input
              required
              maxLength={120}
              autoFocus={!!draft.term}
              placeholder="Ex.: Batida de carro"
              value={equivalent}
              onChange={(e) => setEquivalent(e.target.value)}
            />
          </label>
          {fix ? (
            <label>
              <span>
                O que está errado? <i>opcional</i>
              </span>
              <textarea
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          ) : (
            <label>
              <span>
                Exemplo <i>opcional</i>
              </span>
              <input
                maxLength={200}
                placeholder="Ex.: Deu uma pechada feia na esquina."
                value={example}
                onChange={(e) => setExample(e.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <small>Não coloque dados pessoais.</small>
            <button className="primary" disabled={step === 'busy'}>
              {step === 'busy' ? <LoaderCircle className="spin" /> : <Check />} Enviar
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}
