import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto'
import express, { type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Db } from 'mongodb'
import { create, discard, edit, pending, refresh, remove, restore } from './dictionary.js'
import type { Scout } from './ai.js'
import { approve, check, decline, discover, research, resolve, suggestions } from './suggestions.js'
import {
  discoverSchema,
  Fault,
  idsSchema,
  keySchema,
  researchSchema,
  passwordSchema,
  termSchema,
  versionSchema,
} from './guard.js'

const sessionMs = 8 * 60 * 60 * 1000
const minimum = 12

// Uma senha, definida no servidor. A sessão é um carimbo assinado: não há conta nem cookie.
export function admin(db: Db, password = '', scout?: Scout) {
  const router = express.Router()
  const secret =
    password.length >= minimum ? scryptSync(password, 'tradugiria-painel', 32) : undefined
  const sign = (value: string) => createHmac('sha256', secret!).update(value).digest()
  const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)

  router.use(express.json({ limit: '64kb', strict: true }))
  router.get('/session', (_req, res) => {
    res.json({ configured: !!secret })
  })
  router.post(
    '/session',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 5,
      skipSuccessfulRequests: true,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Muitas tentativas. Aguarde 15 minutos para tentar de novo.' },
    }),
    (req, res) => {
      if (!secret) throw new Fault(503, 'O painel ainda não tem senha no servidor.')
      const body = passwordSchema.safeParse(req.body)
      if (!body.success || !same(sign('senha:' + body.data.password), sign('senha:' + password)))
        throw new Fault(401, 'Senha incorreta.')
      const expires = String(Date.now() + sessionMs)
      res.json({ token: expires + '.' + sign('sessao:' + expires).toString('hex') })
    },
  )

  const signedIn: RequestHandler = (req, _res, next) => {
    const [expires, mark] = (req.get('Authorization') ?? '').replace(/^Bearer /, '').split('.')
    if (
      !secret ||
      !mark ||
      !(Number(expires) > Date.now()) ||
      !same(Buffer.from(mark, 'hex'), sign('sessao:' + expires))
    )
      throw new Fault(401, 'Entre de novo para continuar.')
    next()
  }
  router.use(signedIn)

  const valid = <T>(result: { success: boolean; data?: T }): T => {
    if (!result.success) throw new Fault(400, 'Confira os campos preenchidos.')
    return result.data!
  }
  // Salvar a gíria a partir de uma sugestão também tira a sugestão da fila.
  const settled = async (id: unknown) => {
    if (typeof id === 'string') await resolve(db, id)
  }
  router.get('/entries', async (_req, res) => {
    const entries = await refresh(db)
    res.json({
      entries,
      pending: await pending(db),
      suggestions: await suggestions(db),
      ai: !!scout,
    })
  })
  router.post('/entries', async (req, res) => {
    const made = await create(db, valid(termSchema.safeParse(req.body)))
    await settled(req.query.suggestion)
    res.status(201).json(made)
  })
  router.put('/entries/:id', async (req, res) => {
    const { version, ...entry } = req.body ?? {}
    const saved = await edit(
      db,
      req.params.id,
      valid(versionSchema.safeParse(version)),
      valid(termSchema.safeParse(entry)),
    )
    await settled(req.query.suggestion)
    res.json(saved)
  })
  router.delete('/entries/:id', async (req, res) => {
    await remove(db, req.params.id, valid(versionSchema.safeParse(req.query.version)))
    res.json({ ok: true })
  })
  router.post('/entries/:id/restore', async (req, res) => {
    res.json(await restore(db, req.params.id))
  })
  router.post('/suggestions', async (req, res) => {
    const { items, publish } = valid(researchSchema.safeParse(req.body))
    await refresh(db)
    res.json(await research(db, items, publish))
  })
  const ids = (body: unknown) => valid(idsSchema.safeParse(body)).ids
  router.post('/suggestions/discover', async (req, res) => {
    const wanted = valid(discoverSchema.safeParse(req.body))
    await refresh(db)
    res.json({ ids: await discover(db, wanted, scout) })
  })
  router.post('/suggestions/check', async (req, res) => {
    await check(db, ids(req.body).slice(0, 4), scout)
    res.json({ ok: true })
  })
  router.post('/suggestions/approve', async (req, res) => {
    const chosen = ids(req.body)
    await refresh(db)
    res.json(await approve(db, chosen))
  })
  router.post('/suggestions/decline', async (req, res) => {
    for (const id of ids(req.body)) await decline(db, id)
    res.json({ ok: true })
  })
  router.post('/pending/discard', async (req, res) => {
    await discard(db, valid(keySchema.safeParse(req.body)).key)
    res.json({ ok: true })
  })
  return router
}
