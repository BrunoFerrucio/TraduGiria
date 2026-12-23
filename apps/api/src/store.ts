import { MongoClient, type Db, type Document } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { phraseKey } from '../../../packages/contracts/src/memory.js'
import { env, production, dayMs, root } from './config.js'
import { digest, Fault } from './guard.js'
import {
  clean,
  regions,
  type Answer,
  type Entry,
  type Query,
  type Result,
} from '../../../packages/contracts/src/index.js'
type Doc = Document & { _id: string }
export const collection = (db: Db, key: string) => db.collection<Doc>(key)
export async function connect(uri = env.MONGODB_URI) {
  let closeLocal = async () => {}
  if (!uri) {
    if (production) throw Error('Configure MONGODB_URI em produção.')
    // Só existe em desenvolvimento. O nome em variável deixa a API compilar sem ele em produção.
    const local: string = 'mongodb-memory-server-core'
    const { MongoMemoryServer } = await import(local)
    // As gírias do painel e o orçamento da IA sobrevivem a uma reinicialização.
    const dbPath = resolve(root, '.cache/mongo')
    await mkdir(dbPath, { recursive: true, mode: 0o700 })
    const tmp = await MongoMemoryServer.create({
      instance: { ip: '127.0.0.1', dbPath, storageEngine: 'wiredTiger' },
    })
    uri = tmp.getUri() as string
    closeLocal = async () => {
      await tmp.stop()
    }
    console.info('MongoDB local em .cache/mongo')
  }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 12 })
  const db = client.db(env.MONGODB_DB || 'tradugiria')
  await client.connect()
  await Promise.all([
    db.collection('answers').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('answers').createIndex({ version: 1 }),
    db.collection('answers').createIndex({ termKey: 1 }),
    db.collection('votes').createIndex({ version: 1, voter: 1 }, { unique: true }),
    db.collection('votes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('suggestions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('suggestions').createIndex({ key: 1 }),
    db.collection('limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])
  return {
    db,
    close: async () => {
      await client.close()
      await closeLocal()
    },
  }
}

// Uma cidade usa a memória do seu estado. Zonas, bairros e grupos têm fala própria.
export function area(id: string) {
  const place = regions.get(id)
  return place?.kind === 'Cidade' ? place.uf : id
}

// Maiúsculas, espaços e pontuação final não justificam pagar outra consulta.
// Acentos e “?” ficam, porque podem mudar o sentido. Siglas também: “TRI” não é “tri”.
export const keyOf = (q: Query) =>
  digest(
    JSON.stringify([
      q.text
        .normalize('NFC')
        .replace(/[\s.!…]+$/u, '')
        .trim()
        .split(/\s+/)
        .map((word, _, all) =>
          all.length > 1 && /^\p{Lu}{2,}$/u.test(word) && q.text !== q.text.toUpperCase()
            ? word
            : word.toLowerCase(),
        )
        .join(' '),
      area(q.from),
      area(q.to),
      q.fromDetail,
      q.toDetail,
    ]),
  )

const doubtMs = 7 * dayMs
// “context” é o que o dicionário sabe hoje sobre a frase. Se mudou, vale perguntar de novo.
// “research” indica que ainda dá para pesquisar uma dúvida que ficou sem pesquisa.
export async function stored(
  db: Db,
  key: string,
  context?: string,
  research = false,
): Promise<Result | undefined> {
  const doc = await collection(db, 'answers').findOne({
    _id: key,
    expiresAt: { $gt: new Date() },
  })
  if (!doc) return
  const answer = doc.answer as Answer
  // O que foi descartado no painel vale por mais tempo do que uma dúvida e não é refeito.
  const doubt = answer.uncertain && doc.expiresAt.getTime() <= Date.now() + doubtMs
  if (context !== undefined && (doc.context ?? (doubt ? undefined : context)) !== context) return
  if (research && doubt && !doc.searched) return
  if (answer.uncertain) return { ...answer, source: 'suggestion' }
  return {
    ...answer,
    version: doc.version,
    source: 'cache',
    ...(doc.contested
      ? {
          uncertain: true,
          explanation: 'Várias pessoas discordaram desta resposta. ' + answer.explanation,
        }
      : {}),
  }
}

// Uma dúvida também é lembrada, por menos tempo, para não ser cobrada a cada tentativa.
export async function remember(
  db: Db,
  q: Query,
  result: Result,
  context?: string,
  searched = false,
): Promise<Result> {
  const { source, version: _, ...answer } = result
  const version = randomUUID()
  const single = /^[\p{L}'’-]+(?: [\p{L}'’-]+){0,2}$/u.test(q.text)
  await collection(db, 'answers').replaceOne(
    { _id: keyOf(q) },
    {
      answer,
      version,
      ...(context !== undefined && { context, searched }),
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + (answer.uncertain ? doubtMs : 180 * dayMs)),
      ...(single && !answer.uncertain ? { term: q.text, termKey: phraseKey(q.text) } : {}),
    },
    { upsert: true },
  )
  return answer.uncertain ? result : { ...answer, source, version }
}

export const judge = (db: Db, version: string, approved: boolean, contested: boolean) =>
  collection(db, 'answers').updateOne({ version }, { $set: { approved, contested } })

// A IA pode errar com convicção. Só entra no dicionário o que alguém aprovou.
export async function learned(db: Db): Promise<Entry[]> {
  const docs = await collection(db, 'answers')
    .find({ term: { $exists: true }, approved: true, expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .limit(150)
    .toArray()
  const unique = new Map<string, Entry>()
  for (const { term, answer } of docs) {
    const key = clean(term)
    if (!unique.has(key))
      unique.set(key, {
        term,
        uf: regions.get(answer.origin)?.uf ?? 'BR',
        definition: answer.explanation,
        example: '',
        variants: [],
        source: 'ai',
      })
  }
  return [...unique.values()]
}

export const dayKey = (now: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(
    now,
  )
export const ceiling = 1_000_000_000 // nanodólares
export async function reserve(db: Db, max: number, now = new Date()) {
  if (!Number.isSafeInteger(max) || max < 1 || max > ceiling)
    throw new Fault(503, 'Preço não disponível.')
  const col = collection(db, 'usage_daily'),
    _id = dayKey(now),
    id = randomUUID()
  await col.updateOne({ _id }, { $setOnInsert: { spent: 0 } }, { upsert: true })
  const record = await col.findOneAndUpdate(
    { _id, spent: { $lte: ceiling - max }, blocked: { $ne: true } },
    { $inc: { spent: max }, $set: { ['pending.' + id]: max } },
    { returnDocument: 'after' },
  )
  if (!record)
    throw new Fault(503, 'Limite diário de IA atingido. Você ainda pode consultar o dicionário.')
  if (record.spent >= ceiling * 0.8 && record.spent - max < ceiling * 0.8)
    console.warn('Orçamento de IA em 80% ou mais.')
  return async (actual: number) => {
    if (!Number.isSafeInteger(actual) || actual < 0) return
    const path = 'pending.' + id
    await col.updateOne(
      { _id, [path]: max },
      {
        $inc: { spent: actual - max, calls: 1 },
        $unset: { [path]: '' },
        ...(actual > max ? { $set: { blocked: true } } : {}),
      },
    )
  }
}
export async function limited(db: Db, scope: string, max: number) {
  const minute = Math.floor(Date.now() / 60000)
  const doc = await collection(db, 'limits').findOneAndUpdate(
    { _id: digest(scope + ':' + minute) },
    { $inc: { hits: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 120000) } },
    { upsert: true, returnDocument: 'after' },
  )
  if (!doc || doc.hits > max)
    throw new Fault(429, 'Muitas solicitações. Aguarde um minuto para tentar de novo.')
}

// Quantas pesquisas o público ainda pode disparar hoje.
export async function allowed(db: Db, scope: string, max: number, now = new Date()) {
  const doc = await collection(db, 'limits').findOneAndUpdate(
    { _id: digest(scope + ':' + dayKey(now)) },
    { $inc: { hits: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + 2 * dayMs) } },
    { upsert: true, returnDocument: 'after' },
  )
  return !!doc && doc.hits <= max
}
