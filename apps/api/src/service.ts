import { randomUUID } from 'node:crypto'
import type { Db } from 'mongodb'
import {
  type Answer,
  type Query,
  type Result,
  type Example,
} from '../../../packages/contracts/src/index.js'
import { containsExpression, phraseKey } from '../../../packages/contracts/src/memory.js'
import { allowed, collection, judge, keyOf, limited, remember, stored } from './store.js'
import { reviewed } from './lessons.js'
import type { Translator } from './ai.js'
import { guard, shared, Fault } from './guard.js'
import { contextOf, lookup, managed, suggestion, partial } from './lexicon.js'
import { dayMs, setting } from './config.js'

const searchesPerDay = setting('AI_SEARCHES_PER_DAY', 20, 60)

export const unknown = (q: Pick<Query, 'from'>): Answer => ({
  translation: 'Ainda não conheço essa expressão.',
  explanation:
    'Prefiro não adivinhar. Tente a frase completa ou, se você souber o sentido, clique em Sugerir.',
  uncertain: true,
  origin: q.from,
  meanings: [],
  alternatives: [],
})

// A ordem é sempre da consulta gratuita para a paga:
// dicionário → grafia parecida → memória compartilhada → IA → busca na internet (uma vez por expressão).
export function service(db: Db, ai?: Translator, search?: Translator) {
  const pending = new Map<string, Promise<Result>>()

  async function ask(q: Query, voter: string, network: string, hint?: Example): Promise<Result> {
    if (!ai) {
      const part = partial(q)
      if (part) return { ...part, source: 'dictionary' }
      throw new Fault(
        503,
        'Essa expressão ainda não está no dicionário e a IA está desativada. Tente “Afude”, “Bah” ou “Uai”.',
      )
    }
    await limited(db, 'ai:' + voter, 5)
    await limited(db, 'net:' + network, 40)
    try {
      const answer = await ai(q, hint)
      return answer.uncertain
        ? { ...unknown(q), source: 'suggestion' }
        : { ...answer, origin: q.from === 'auto' ? answer.origin : q.from, source: 'ai' }
    } catch (e) {
      const part = partial(q)
      if (part && e instanceof Fault && e.status === 503) return { ...part, source: 'dictionary' }
      throw e
    }
  }

  // Sem saldo ou com a busca fora do ar, a dúvida fica como está e pode ser pesquisada depois.
  async function lookOnline(q: Query): Promise<Result | undefined> {
    try {
      if (!(await allowed(db, 'busca', searchesPerDay))) return
      const answer = await search!(q)
      return answer.uncertain
        ? { ...unknown(q), source: 'suggestion' }
        : { ...answer, origin: q.from === 'auto' ? answer.origin : q.from, source: 'ai' }
    } catch (e) {
      console.warn('Busca na internet não concluída.', e instanceof Fault ? e.status : '')
    }
  }

  async function recallOrAsk(q: Query, voter: string, network: string): Promise<Result> {
    const context = contextOf(q)
    // Só expressões curtas e públicas, sobre as quais o dicionário não sabe nada.
    const research = !!search && !context && phraseKey(q.text).split(' ').length <= 4
    const saved = await stored(db, keyOf(q), context, research)
    if (saved) return saved
    const result = await ask(q, voter, network)
    if (research && result.source === 'suggestion') {
      const found = await lookOnline(q)
      if (found) return remember(db, q, found, context, true)
    }
    // Respostas parciais do dicionário não ocupam o lugar de uma tradução.
    return result.source === 'dictionary' ? result : remember(db, q, result, context)
  }

  async function translate(
    q: Query,
    voter: string,
    network: string,
    hint?: Example,
  ): Promise<Result> {
    guard(q)
    if (hint) {
      guard({ ...q, text: hint.text })
      guard({ ...q, text: hint.translation })
      if (!containsExpression(q.text, hint.text))
        throw new Fault(400, 'O exemplo não corresponde à frase.')
    }
    const own = managed(q)
    if (own) return { ...own, source: 'dictionary' }
    const lesson = reviewed(q)
    if (lesson) return lesson
    // Uma referência pessoal nunca participa da fila ou da memória públicas.
    if (hint && ai) return ask(q, voter, network, hint)
    const entry = lookup(q)
    if (entry) return { ...entry, source: 'dictionary' }
    const tip = suggestion(q)
    if (tip) return { ...tip, source: 'suggestion' }
    if (!shared(q)) return ask(q, voter, network)
    const key = keyOf(q)
    const match = pending.get(key)
    if (match) return match
    const work = recallOrAsk(q, voter, network).finally(() => pending.delete(key))
    pending.set(key, work)
    return work
  }

  // Votos não acionam a IA. A resposta contestada passa a ser exibida como duvidosa.
  async function vote(version: string, voter: string, positive: boolean) {
    const doc = await collection(db, 'answers').findOne({ version })
    if (!doc || doc.expiresAt <= new Date())
      throw new Fault(404, 'Essa tradução expirou ou já foi revista.')
    const votes = collection(db, 'votes')
    await votes.updateOne(
      { version, voter },
      {
        $set: { positive, expiresAt: new Date(Date.now() + 180 * dayMs) },
        $setOnInsert: { _id: randomUUID() },
      },
      { upsert: true },
    )
    const negative = await votes.countDocuments({ version, positive: false })
    const favorable = await votes.countDocuments({ version, positive: true })
    await judge(db, version, favorable > negative, negative >= 3 && negative > favorable)
  }

  return { translate, vote }
}
