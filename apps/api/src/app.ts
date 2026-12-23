import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import type { Db } from 'mongodb'
import { clean } from '../../../packages/contracts/src/index.js'
import type { Scout, Translator } from './ai.js'
import { suggest } from './suggestions.js'
import {
  assertPublic,
  digest,
  Fault,
  suggestionSchema,
  translationSchema,
  voteSchema,
  voterSchema,
} from './guard.js'
import { env, production } from './config.js'
import { service } from './service.js'
import { learned } from './store.js'
import { current, entry } from './lexicon.js'
import { admin } from './admin.js'
import { Conflict, refreshSoon } from './dictionary.js'
export function createApp(db: Db, ai?: Translator, password = env.ADMIN_PASSWORD, scout?: Scout) {
  const api = express()
  const core = service(db, ai, scout?.explain)
  api.disable('x-powered-by')
  if (production) api.set('trust proxy', 1)
  const origins = (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((x) => x.trim())
  api.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  api.use((req, res, next) => {
    const origin = req.headers.origin
    if (origin) {
      if (!origins.includes(origin)) return res.status(403).end()
      res.set('Access-Control-Allow-Origin', origin).vary('Origin')
      res.set('Access-Control-Allow-Headers', 'Content-Type,X-Visitor,Authorization')
      res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
    }
    if (req.method === 'OPTIONS') return res.status(204).end()
    res.set('Cache-Control', 'no-store')
    next()
  })
  api.get('/health', async (_, res) => {
    await db.command({ ping: 1 })
    res.json({ ok: true, ai: !!ai })
  })
  api.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit: 100,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Muitas consultas. Tente novamente em um minuto.' },
    }),
  )
  api.use('/api/admin', admin(db, password, scout))
  api.use(express.json({ limit: '5kb', strict: true }))
  api.use((_req, _res, next) => {
    refreshSoon(db)
    next()
  })
  api.get('/api/dictionary', async (req, res) => {
    const query = typeof req.query.q === 'string' ? clean(req.query.q.slice(0, 80)) : ''
    const entries = [...current().map(entry), ...(await learned(db))]
    res.json(entries.filter((e) => clean(e.term).includes(query)))
  })
  api.post('/api/translations', async (req, res) => {
    const result = translationSchema.safeParse(req.body)
    const visitor = voterSchema.safeParse(req.get('X-Visitor'))
    if (!result.success || !visitor.success)
      throw new Fault(400, 'Verifique a expressão e as regiões selecionadas.')
    const { hint, ...query } = result.data
    res.json(await core.translate(query, digest(visitor.data), req.ip || 'unknown', hint))
  })
  api.post(
    '/api/suggestions',
    rateLimit({
      windowMs: 10 * 60000,
      limit: 20,
      message: { error: 'Você enviou várias sugestões seguidas. Aguarde alguns minutos.' },
    }),
    async (req, res) => {
      const body = suggestionSchema.safeParse(req.body),
        visitor = voterSchema.safeParse(req.get('X-Visitor'))
      if (!body.success || !visitor.success)
        throw new Fault(400, 'Preencha a gíria e o que ela significa.')
      const { term, equivalent, example, note } = body.data
      assertPublic(term, equivalent, example, note)
      await suggest(db, body.data, digest('sugestao:' + visitor.data))
      // A resposta é sempre a mesma, seja a sugestão nova ou repetida.
      res.status(201).json({ ok: true })
    },
  )
  api.post(
    '/api/votes',
    rateLimit({
      windowMs: 60000,
      limit: 24,
      message: { error: 'Aguarde um minuto para avaliar novamente.' },
    }),
    async (req, res) => {
      const body = voteSchema.safeParse(req.body),
        visitor = voterSchema.safeParse(req.get('X-Visitor'))
      if (!body.success || !visitor.success) throw new Fault(400, 'Avaliação inválida.')
      await core.vote(
        body.data.version,
        digest(visitor.data + ':' + body.data.version),
        body.data.positive,
      )
      res.json({ ok: true })
    },
  )
  api.use((_req, res) => {
    res.status(404).json({ error: 'Caminho não encontrado.' })
  })
  const onError: ErrorRequestHandler = (err, req, res, _next) => {
    if (err instanceof Fault) {
      if (err.status === 429) res.set('Retry-After', '60')
      res.status(err.status).json({
        error: err.message,
        ...(err instanceof Conflict && { code: err.code, id: err.id }),
      })
      return
    }
    if ([400, 413, 415].includes(err.status)) {
      res.status(err.status).json({ error: 'Dados inválidos ou muito longos.' })
      return
    }
    console.error('Falha interna', req.method, err.name)
    res
      .status(503)
      .json({ error: 'Não foi possível concluir agora. Tente novamente em instantes.' })
  }
  api.use(onError)
  return api
}
