import { randomUUID } from 'node:crypto'
import type { Db } from 'mongodb'
import type { Check, Suggestion, Term } from '../../../packages/contracts/src/index.js'
import { phraseKey } from '../../../packages/contracts/src/memory.js'
import type { Scout } from './ai.js'
import { dayMs } from './config.js'
import { create, edit, list } from './dictionary.js'
import { Fault } from './guard.js'
import { current, forms } from './lexicon.js'
import { collection } from './store.js'

// Nada daqui aparece no site antes de o dono aprovar.
const table = (db: Db) => collection(db, 'suggestions')
const open = { status: 'open' }
const queueLimit = 1000
const later = () => new Date(Date.now() + 180 * dayMs)
const keyOf = (entry: Term) =>
  [entry.uf, phraseKey(entry.term), phraseKey(entry.equivalent)].join('|')

export function existing(entry: Pick<Term, 'uf' | 'term'>) {
  const key = phraseKey(entry.term)
  const same = current().filter((s) => forms(s).some((form) => phraseKey(form) === key))
  return same.find((s) => s.uf === entry.uf) ?? (entry.uf === 'BR' ? same[0] : undefined)
}

type Origin = Pick<Suggestion, 'origin' | 'note' | 'sources' | 'check'>
async function add(db: Db, entry: Term, info: Origin, voter?: string) {
  const key = keyOf(entry)
  // Repetida, conta mais um pedido. Já recusada, continua recusada.
  const known = await table(db).findOne({ key })
  if (known) {
    if (voter)
      await table(db).updateOne(
        { _id: known._id, voters: { $ne: voter } },
        { $inc: { count: 1 }, $addToSet: { voters: voter } },
      )
    return false
  }
  if ((await table(db).countDocuments(open)) >= queueLimit)
    throw new Fault(429, 'Recebemos muitas sugestões hoje. Tente de novo amanhã.')
  await table(db).insertOne({
    _id: randomUUID(),
    key,
    entry,
    ...info,
    ...open,
    count: 1,
    voters: voter ? [voter] : [],
    createdAt: new Date(),
    expiresAt: later(),
  })
  return true
}

export const suggest = (
  db: Db,
  { note, ...data }: Pick<Term, 'uf' | 'term' | 'equivalent' | 'example'> & { note: string },
  voter: string,
) =>
  add(
    db,
    { ...data, definition: '', variants: [], other: '', targets: {} },
    { origin: 'site', note, sources: [] },
    voter,
  )

export async function suggestions(db: Db): Promise<Suggestion[]> {
  const docs = await table(db).find(open).sort({ count: -1, createdAt: 1 }).limit(200).toArray()
  return docs.map((d) => ({
    id: d._id,
    entry: d.entry,
    note: d.note,
    fixes: (existing(d.entry) as { id?: string } | undefined)?.id,
    origin: d.origin,
    sources: d.sources,
    count: d.count,
    check: d.check,
  }))
}

// Aprovada, sai da fila. Recusada, fica guardada para não voltar.
export const resolve = (db: Db, id: string) => table(db).deleteOne({ _id: id })
export async function decline(db: Db, id: string) {
  const done = await table(db).updateOne(
    { _id: id, ...open },
    { $set: { status: 'declined', voters: [], note: '', expiresAt: later() } },
  )
  if (!done.matchedCount) throw new Fault(404, 'Esta sugestão já foi resolvida.')
}

const offline = () =>
  new Fault(
    503,
    'A pesquisa com IA está desligada. Você pode aprovar ou recusar por conta própria.',
  )
const pick = (db: Db, ids: string[]) =>
  table(db)
    .find({ _id: { $in: ids }, ...open })
    .toArray()

// Duas por vez, para sobrar lugar na IA para quem está usando o tradutor.
export async function check(db: Db, ids: string[], scout?: Scout) {
  if (!scout) throw offline()
  const queue = await pick(db, ids)
  const work = async () => {
    for (let doc = queue.shift(); doc; doc = queue.shift()) {
      const result = await scout.verify(doc.entry, existing(doc.entry)?.equivalent)
      await table(db).updateOne({ _id: doc._id }, { $set: { check: result } })
    }
  }
  await Promise.all([work(), work()])
}

const topics = [
  'fala dos jovens',
  'interior e zona rural',
  'comida e bebida',
  'festa e música',
  'futebol',
  'trabalho e dinheiro',
  'trânsito e cidade',
  'família e namoro',
  'expressões antigas e ditados',
  'elogios e reclamações',
]
export async function discover(
  db: Db,
  { uf, theme, amount }: { uf: string; theme: string; amount: number },
  scout?: Scout,
) {
  if (!scout) throw offline()
  // Sem tema escolhido, sorteia um. Buscas genéricas trazem sempre as mesmas gírias famosas.
  const topic = theme || topics[Math.floor(Math.random() * topics.length)]
  const found = await scout.discover(uf, topic)
  const ids: string[] = []
  for (const { entry, source } of found) {
    if (ids.length >= amount) break
    if (existing(entry)) continue
    if (await add(db, entry, { origin: 'pesquisa', note: '', sources: [source] })) {
      const doc = await table(db).findOne({ key: keyOf(entry) })
      if (doc) ids.push(doc._id)
    }
  }
  return ids
}

// Aprovação em lote. O que não puder ser publicado continua na fila, com o motivo.
export async function approve(db: Db, ids: string[]) {
  const approved: string[] = []
  const failed: { term: string; reason: string }[] = []
  for (const { _id, entry, check: opinion } of await pick(db, ids)) {
    const definition =
      entry.definition || opinion?.definition || `Quer dizer “${entry.equivalent}”.`
    const same = existing(entry) as { id: string } | undefined
    try {
      if (same) {
        const now = (await list(db)).find((x) => x.id === same.id)!
        const { id, version, mine, edited, hidden, ...kept } = now
        await edit(db, id, version, {
          ...kept,
          equivalent: entry.equivalent,
          definition,
          example: entry.example || kept.example,
          // Os equivalentes por estado eram do sentido antigo.
          targets: entry.targets,
        })
      } else await create(db, { ...entry, definition })
      await resolve(db, _id)
      approved.push(entry.term)
    } catch (e) {
      if (!(e instanceof Fault)) throw e
      failed.push({ term: entry.term, reason: e.message })
    }
  }
  return { approved, failed }
}

// Entrada da pesquisa. Vai para a fila ou, se o dono pediu, direto para o dicionário.
export async function research(
  db: Db,
  items: (Term & {
    note: string
    sources: string[]
    check?: Pick<Check, 'verdict' | 'reason'>
  })[],
  publish: boolean,
) {
  const added: string[] = []
  const skipped: { term: string; reason: string }[] = []
  for (const { note, sources, check: opinion, ...entry } of items) {
    const same = existing(entry)
    if (same && phraseKey(same.equivalent) === phraseKey(entry.equivalent)) {
      skipped.push({ term: entry.term, reason: 'já está no dicionário' })
      continue
    }
    if (publish && same) {
      skipped.push({ term: entry.term, reason: 'já existe com outro sentido; envie para a fila' })
      continue
    }
    if (publish) {
      await create(db, entry)
      added.push(entry.term)
    } else if (
      await add(db, entry, {
        origin: 'pesquisa',
        note,
        sources,
        ...(opinion && { check: { source: '', better: '', definition: '', ...opinion } }),
      })
    )
      added.push(entry.term)
    else skipped.push({ term: entry.term, reason: 'já está na fila ou foi recusada' })
  }
  return { added, skipped }
}
