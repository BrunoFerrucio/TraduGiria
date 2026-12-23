import { randomUUID } from 'node:crypto'
import type { Db } from 'mongodb'
import type { Managed, Pending, Term } from '../../../packages/contracts/src/index.js'
import { regions } from '../../../packages/contracts/src/index.js'
import { phraseKey } from '../../../packages/contracts/src/memory.js'
import { dayMs } from './config.js'
import { Fault } from './guard.js'
import { current, forms, seeds, use } from './lexicon.js'
import { unknown } from './service.js'
import { collection } from './store.js'

// O banco guarda só as gírias criadas no painel e as alterações feitas nas do projeto.
const table = (db: Db) => collection(db, 'entries')
const original = new Map(seeds.map((s) => [s.id, s]))
let loadedAt = 0

export class Conflict extends Fault {
  constructor(
    message: string,
    public code: 'duplicate' | 'stale',
    public id?: string,
  ) {
    super(409, message)
  }
}

export async function list(db: Db): Promise<Managed[]> {
  const docs = await table(db).find().toArray()
  const changed = new Map(docs.map((d) => [d._id, d]))
  const view = (
    id: string,
    version: string,
    term: Term,
    flags: Partial<Managed> = {},
  ): Managed => ({
    id,
    version,
    uf: term.uf,
    term: term.term,
    equivalent: term.equivalent,
    definition: term.definition,
    example: term.example,
    variants: term.variants,
    other: term.other,
    targets: term.targets,
    mine: false,
    edited: false,
    hidden: false,
    ...flags,
  })
  const kept = seeds.map((s) => {
    const doc = changed.get(s.id)
    if (!doc) return view(s.id, 'original', s)
    return doc.hidden
      ? view(s.id, doc.version, s, { hidden: true })
      : view(s.id, doc.version, doc.entry, { edited: true })
  })
  const mine = docs
    .filter((d) => !original.has(d._id) && !d.hidden)
    .map((d) => view(d._id, d.version, d.entry, { mine: true }))
  return [...mine, ...kept]
}

export async function refresh(db: Db) {
  loadedAt = Date.now()
  const all = await list(db)
  use(all.filter((s) => !s.hidden).map((s) => ({ ...s, mine: s.mine || s.edited })))
  return all
}

// Outra instância (ou o seu computador, com o mesmo banco) pode ter alterado o dicionário.
export function refreshSoon(db: Db) {
  if (Date.now() - loadedAt > 30_000)
    refresh(db).catch(() => console.warn('Dicionário não recarregado.'))
}

function assertUnique(entry: Term, ownId?: string) {
  const keys = new Set(forms(entry).map(phraseKey))
  const same = (current() as Managed[]).find(
    (s) =>
      s.id !== ownId && s.uf === entry.uf && forms(s).some((form) => keys.has(phraseKey(form))),
  )
  if (same) throw new Conflict(`“${same.term}” já existe neste estado.`, 'duplicate', same.id)
}

const stale = () => new Conflict('Esta gíria foi alterada em outra aba ou computador.', 'stale')

// A gíria passa a ser respondida pelo dicionário. A resposta antiga da IA não é mais necessária.
const settle = (db: Db, entry: Term) =>
  collection(db, 'answers').deleteMany({ termKey: { $in: forms(entry).map(phraseKey) } })

export async function create(db: Db, entry: Term) {
  await refresh(db)
  assertUnique(entry)
  const id = randomUUID()
  await table(db).insertOne({ _id: id, version: randomUUID(), entry, updatedAt: new Date() })
  await settle(db, entry)
  return found(await refresh(db), id)
}

export async function edit(db: Db, id: string, version: string, entry: Term) {
  await refresh(db)
  assertUnique(entry, id)
  await put(db, id, version, { entry })
  await settle(db, entry)
  return found(await refresh(db), id)
}

// Uma gíria sua é apagada. Uma gíria do projeto fica oculta e pode ser restaurada.
export async function remove(db: Db, id: string, version: string) {
  if (original.has(id)) await put(db, id, version, { hidden: true })
  else if (!(await table(db).deleteOne({ _id: id, version })).deletedCount) throw stale()
  await refresh(db)
}

export async function restore(db: Db, id: string) {
  const seed = original.get(id)
  if (!seed) throw new Fault(404, 'Só gírias originais do projeto podem ser restauradas.')
  await refresh(db)
  assertUnique(seed, id)
  await table(db).deleteOne({ _id: id })
  return found(await refresh(db), id)
}

async function put(db: Db, id: string, version: string, data: { entry?: Term; hidden?: boolean }) {
  const doc = { version: randomUUID(), updatedAt: new Date(), ...data }
  if (version === 'original' && original.has(id)) {
    try {
      await table(db).insertOne({ _id: id, ...doc })
    } catch (e: any) {
      throw e.code === 11000 ? stale() : e
    }
    return
  }
  const result = await table(db).replaceOne({ _id: id, version }, doc)
  if (!result.matchedCount) throw stale()
}

function found(all: Managed[], id: string) {
  const entry = all.find((s) => s.id === id)
  if (!entry) throw new Fault(404, 'Gíria não encontrada.')
  return entry
}

// Expressões curtas que a IA respondeu e que ainda não estão no dicionário.
export async function pending(db: Db): Promise<Pending[]> {
  const docs = await collection(db, 'answers')
    .find({ termKey: { $exists: true }, expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray()
  const known = new Set(current().flatMap((s) => forms(s).map(phraseKey)))
  const unique = new Map<string, Pending>()
  for (const { term, termKey, answer, contested } of docs)
    if (!known.has(termKey) && !unique.has(termKey))
      unique.set(termKey, {
        key: termKey,
        term,
        uf: regions.get(answer.origin)?.uf ?? '',
        equivalent: answer.translation,
        definition: answer.explanation,
        other: answer.alternatives[0]?.definition ?? '',
        contested: !!contested,
      })
  return [...unique.values()]
}

// Descartar faz o site dizer que não conhece a expressão, sem perguntar de novo à IA.
export const discard = (db: Db, key: string) =>
  collection(db, 'answers').updateMany(
    { termKey: key },
    {
      $set: {
        answer: unknown({ from: 'auto' }),
        expiresAt: new Date(Date.now() + 180 * dayMs),
      },
      $unset: { term: '', termKey: '', context: '', approved: '', contested: '' },
    },
  )
