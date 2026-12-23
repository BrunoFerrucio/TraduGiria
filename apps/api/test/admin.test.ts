import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { Server } from 'node:http'
import type { Db } from 'mongodb'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { initial, type Answer } from '../../../packages/contracts/src/index.js'
import { createApp } from '../src/app.js'
import { connect, dayKey } from '../src/store.js'
import { scout, type Model, type Scout } from '../src/ai.js'

const password = 'senha-de-teste-123'
const answer: Answer = {
  translation: 'Muito legal',
  origin: 'RS',
  meanings: [],
  explanation: 'É um elogio.',
  uncertain: false,
  alternatives: [],
}
const q = (text: string, extra = {}) => ({ ...initial, text, ...extra })
let local: MongoMemoryServer, db: Db, stop: () => Promise<void>, server: Server, url: string
let calls = 0
let verified: string[] = []
// Pesquisa simulada: “Errada” não confere e as demais conferem.
const fake: Scout = {
  explain: async () => ({ ...answer, uncertain: true }),
  verify: async (entry) => {
    verified.push(entry.term)
    const wrong = entry.term.startsWith('Errada')
    return {
      verdict: wrong ? 'errada' : 'certa',
      reason: 'Motivo.',
      source: 'https://exemplo.com.br/a',
      better: wrong ? 'Outro sentido' : '',
      definition: wrong ? '' : 'Explicação da busca.',
    }
  },
  discover: async (uf) =>
    ['Pechada', 'Achadinha', 'Sobrando'].map((term) => ({
      entry: { ...novel, uf, term, variants: [], targets: {} },
      source: 'https://exemplo.com.br/b',
    })),
}
before(async () => {
  local = await MongoMemoryServer.create()
  const store = await connect(local.getUri())
  db = store.db
  stop = store.close
  const ai = async () => {
    calls++
    return answer
  }
  server = createApp(db, ai, password, fake).listen(0, '127.0.0.1')
  await new Promise<void>((res) => server.once('listening', res))
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/`
})
after(async () => {
  server?.close()
  await stop?.()
  await local?.stop()
})
async function post(route: string, data: unknown) {
  const res = await fetch(url + route, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-visitor': randomUUID() },
    body: JSON.stringify(data),
  })
  return { status: res.status, body: (await res.json()) as any }
}
async function panel(route: string, method = 'GET', body?: unknown, token = '') {
  const res = await fetch(url + 'admin/' + route, {
    method,
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as any }
}
const enter = async () => (await panel('session', 'POST', { password })).body.token as string
const novel = {
  uf: 'RS',
  term: 'Zorrilhada',
  equivalent: 'Bagunça',
  definition: 'Confusão animada.',
  example: '',
  variants: ['zorrilhar'],
  other: '',
  targets: { SP: 'Zona' },
}

test('o painel exige a senha e recusa sessão ausente, alterada ou vencida', async () => {
  for (const [route, method] of [
    ['entries', 'GET'],
    ['entries', 'POST'],
    ['entries/x', 'PUT'],
    ['entries/x?version=1', 'DELETE'],
    ['pending/discard', 'POST'],
  ])
    assert.equal((await panel(route, method, method === 'GET' ? undefined : {})).status, 401)
  const token = await enter()
  assert.equal((await panel('entries', 'GET', undefined, token)).status, 200)
  const [expires, mark] = token.split('.')
  for (const bad of [
    `${Number(expires) + 1}.${mark}`,
    `1.${mark}`,
    `${expires}.`,
    `${expires}.zz`,
    `NaN.${mark}`,
  ])
    assert.equal((await panel('entries', 'GET', undefined, bad)).status, 401)
  assert.equal((await panel('session', 'POST', { password: 'errada' })).status, 401)
  assert.equal((await panel('session', 'POST', { password: { $ne: '' } })).status, 401)
})

test('o painel fica fechado sem senha forte e trava após cinco erros', async () => {
  for (const [secret, configured] of [
    ['', false],
    ['curta', false],
    [password, true],
  ] as const) {
    const other = createApp(db, undefined, secret).listen(0, '127.0.0.1')
    await new Promise((res) => other.once('listening', res))
    const base = `http://127.0.0.1:${(other.address() as any).port}/api/admin/session`
    const login = async (value: string) =>
      (
        await fetch(base, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ password: value }),
        })
      ).status
    assert.deepEqual(await (await fetch(base)).json(), { configured })
    if (!configured) assert.equal(await login(secret || 'x'), 503)
    else {
      for (let i = 0; i < 5; i++) assert.equal(await login('errada' + i), 401)
      assert.equal(await login(password), 429)
    }
    other.close()
  }
})

test('criar, editar e excluir uma gíria vale na hora para o site', async () => {
  const token = await enter()
  const n = calls
  const made = await panel('entries', 'POST', novel, token)
  assert.equal(made.status, 201)
  assert.equal(made.body.mine, true)
  const ask = async (text: string, extra = {}) => (await post('translations', q(text, extra))).body
  assert.equal((await ask('zorrilhada')).translation, 'Zona')
  assert.equal((await ask('Zorrilhar', { to: 'RJ' })).translation, 'Bagunça')
  assert.equal((await ask('Bagunça', { from: 'SP', to: 'RS' })).translation, 'Zorrilhada')
  assert.equal(calls, n)

  const again = await panel('entries', 'POST', { ...novel, term: 'ZORRILHAR!' }, token)
  assert.equal(again.status, 409)
  assert.equal(again.body.code, 'duplicate')
  assert.equal(again.body.id, made.body.id)
  for (const bad of [
    { ...novel, uf: 'XX' },
    { ...novel, term: '!!!' },
    { ...novel, equivalent: '' },
    { ...novel, targets: { XX: 'a' } },
    { ...novel, extra: 1 },
  ])
    assert.equal((await panel('entries', 'POST', bad, token)).status, 400)

  const path = 'entries/' + encodeURIComponent(made.body.id)
  const next = { ...novel, equivalent: 'Festa', targets: {} }
  const edited = await panel(path, 'PUT', { ...next, version: made.body.version }, token)
  assert.equal(edited.status, 200)
  assert.equal((await ask('zorrilhada')).translation, 'Festa')
  // Outra aba, ainda com a versão antiga, não sobrescreve nem apaga.
  const late = await panel(path, 'PUT', { ...next, version: made.body.version }, token)
  assert.equal(late.body.code, 'stale')
  assert.equal(
    (await panel(path + '?version=' + made.body.version, 'DELETE', undefined, token)).status,
    409,
  )
  assert.equal(
    (await panel(path + '?version=' + edited.body.version, 'DELETE', undefined, token)).status,
    200,
  )
  assert.equal((await ask('zorrilhada')).source, 'ai')
})

test('gíria do projeto pode ser alterada, ocultada e restaurada', async () => {
  const token = await enter()
  const all = async () => (await panel('entries', 'GET', undefined, token)).body.entries as any[]
  const cusco = (await all()).find((e) => e.term === 'Cusco')
  const { id, version, mine, edited, hidden, ...entry } = cusco
  assert.deepEqual([version, mine, edited, hidden], ['original', false, false, false])
  const path = 'entries/' + encodeURIComponent(id)
  const changed = await panel(path, 'PUT', { ...entry, equivalent: 'Cãozinho', version }, token)
  assert.equal(changed.body.edited, true)
  const meaning = async () => (await post('translations', q('cusco'))).body
  assert.equal((await meaning()).translation, 'Cãozinho')
  await panel(path + '?version=' + changed.body.version, 'DELETE', undefined, token)
  assert.equal((await all()).find((e) => e.id === id).hidden, true)
  assert.notEqual((await meaning()).source, 'dictionary')
  await panel(path + '/restore', 'POST', {}, token)
  assert.equal((await meaning()).translation, 'Cachorro')
})

test('o que o dono salva vale mais do que os exemplos do projeto', async () => {
  const token = await enter()
  const own = {
    ...novel,
    term: 'Levei um xixi',
    equivalent: 'Tomei bronca',
    variants: [],
    targets: {},
  }
  const { body } = await panel('entries', 'POST', own, token)
  assert.equal((await post('translations', q('Levei um xixi'))).body.translation, 'Tomei bronca')
  await panel(`entries/${body.id}?version=${body.version}`, 'DELETE', undefined, token)
  assert.equal(
    (await post('translations', q('Levei um xixi'))).body.translation,
    'Levei uma bronca.',
  )
})

test('respostas da IA podem ser aprovadas ou descartadas sem nova cobrança', async () => {
  const token = await enter()
  const queue = async () =>
    (await panel('entries', 'GET', undefined, token)).body.pending.map((p: any) => p.key)
  await post('translations', q('Fubicada'))
  await post('translations', q('fubicada', { to: 'RJ' }))
  await post('translations', q('Trololeta'))
  assert.equal((await queue()).filter((k: string) => k === 'fubicada').length, 1)
  await panel('entries', 'POST', { ...novel, term: 'Fubicada', variants: [], targets: {} }, token)
  assert.equal((await post('translations', q('fubicada'))).body.translation, 'Bagunça')
  await panel('pending/discard', 'POST', { key: 'trololeta' }, token)
  const n = calls
  const { body } = await post('translations', q('trololeta'))
  assert.equal(body.uncertain, true)
  assert.match(body.translation, /não conheço/)
  assert.equal(calls, n)
  const left = await queue()
  assert.ok(!left.includes('fubicada') && !left.includes('trololeta'))
})

const idea = { term: 'Cambichada', uf: 'RS', equivalent: 'Queda', example: '', note: '' }
const queue = async (token: string) =>
  (await panel('entries', 'GET', undefined, token)).body.suggestions as any[]

test('o público sugere, recebe sempre a mesma resposta e nada é publicado', async () => {
  const token = await enter()
  const first = await post('suggestions', idea)
  const repeated = await post('suggestions', { ...idea, term: 'cambichada!' })
  assert.deepEqual([first.status, first.body], [201, { ok: true }])
  assert.deepEqual(repeated, first)
  const mine = (await queue(token)).filter((s) => s.entry.term === 'Cambichada')
  assert.equal(mine.length, 1)
  assert.equal(mine[0].count, 2)
  assert.notEqual((await post('translations', q('cambichada'))).body.source, 'dictionary')
  assert.ok(!JSON.stringify(mine).includes('voter'))
  for (const [bad, status] of [
    [{ ...idea, equivalent: '' }, 400],
    [{ ...idea, uf: 'XX' }, 400],
    [{ ...idea, extra: 1 }, 400],
    [{ ...idea, note: 'veja https://spam.com' }, 422],
    [{ ...idea, equivalent: 'fale com a@b.com' }, 422],
    [{ ...idea, example: 'liga (51) 99999-1234' }, 422],
    [{ ...idea, note: '<b>oi</b>' }, 422],
  ] as const)
    assert.equal((await post('suggestions', bad)).status, status)
})

test('sugestão recusada não volta para a fila', async () => {
  const token = await enter()
  const [{ id }] = (await queue(token)).filter((s) => s.entry.term === 'Cambichada')
  await panel('suggestions/decline', 'POST', { ids: [id] }, token)
  assert.equal((await post('suggestions', idea)).status, 201)
  assert.ok(!(await queue(token)).some((s) => s.entry.term === 'Cambichada'))
})

test('pesquisa com IA só entra na fila, é validada e pode ser aprovada em lote', async () => {
  const token = await enter()
  assert.equal(
    (await panel('suggestions/discover', 'POST', { uf: 'RS', theme: '', amount: 5 })).status,
    401,
  )
  const { body } = await panel(
    'suggestions/discover',
    'POST',
    { uf: 'RS', theme: 'comida', amount: 1 },
    token,
  )
  // “Pechada” já existe e não conta. Depois disso, respeita a quantidade pedida.
  assert.equal(body.ids.length, 1)
  const items = ['Lote um', 'Lote dois', 'Errada'].map((term) => ({
    ...novel,
    term,
    definition: 'Da pesquisa.',
    variants: [],
    targets: {},
    note: '',
    sources: ['https://exemplo.com.br/c'],
  }))
  const sent = await panel('suggestions', 'POST', { items: [...items, items[0]] }, token)
  assert.deepEqual(sent.body.added, ['Lote um', 'Lote dois', 'Errada'])
  assert.equal(sent.body.skipped.length, 1)
  verified = []
  const waiting = (await queue(token)).filter((s) => s.origin === 'pesquisa')
  await panel('suggestions/check', 'POST', { ids: waiting.map((s) => s.id) }, token)
  assert.equal(verified.length, 4)
  const checked = await queue(token)
  assert.equal(checked.find((s) => s.entry.term === 'Errada').check.verdict, 'errada')
  assert.notEqual((await post('translations', q('lote um'))).body.source, 'dictionary')
  const good = checked.filter((s) => s.check?.verdict === 'certa').map((s) => s.id)
  const done = await panel('suggestions/approve', 'POST', { ids: good }, token)
  assert.equal(done.body.approved.length, 3)
  assert.equal((await post('translations', q('lote um'))).body.source, 'dictionary')
  const left = (await queue(token)).map((s) => s.entry.term)
  assert.ok(left.includes('Errada') && !left.includes('Lote um'))
  for (const sources of [['javascript:alert(1)'], ['ftp://a.b']])
    assert.equal(
      (await panel('suggestions', 'POST', { items: [{ ...items[0], sources }] }, token)).status,
      400,
    )
})

test('aprovar uma correção muda o verbete, e salvar pela ficha limpa a fila', async () => {
  const token = await enter()
  await post('suggestions', { ...idea, term: 'Guaipeca', equivalent: 'Cachorrinho de rua' })
  const [fix] = (await queue(token)).filter((s) => s.entry.term === 'Guaipeca')
  assert.equal(fix.fixes, 'RS:guaipeca')
  await panel('suggestions/check', 'POST', { ids: [fix.id] }, token)
  await panel('suggestions/approve', 'POST', { ids: [fix.id] }, token)
  const { body } = await post('translations', q('guaipeca'))
  assert.equal(body.translation, 'Cachorrinho de rua')
  assert.equal(body.explanation, 'Explicação da busca.')
  await post('suggestions', { ...idea, term: 'Fichada nova' })
  const [added] = (await queue(token)).filter((s) => s.entry.term === 'Fichada nova')
  const entry = { ...novel, term: 'Fichada nova', variants: [], targets: {} }
  await panel('entries?suggestion=' + added.id, 'POST', entry, token)
  assert.ok(!(await queue(token)).some((s) => s.id === added.id))
})

test('a pesquisa obriga a busca, cobra as buscas no orçamento e só aceita fonte real', async () => {
  const claude: Model = {
    key: 'x',
    id: 'claude-haiku-5-5',
    vendor: 'claude',
    input: 100,
    output: 500,
    latency: 1,
  }
  assert.equal(scout(db, [{ ...claude, vendor: 'openai' }]), undefined)
  const spent = async () =>
    Number(
      (await db.collection<any>('usage_daily').findOne({ _id: dayKey(new Date()) }))?.spent ?? 0,
    )
  const answer = (fonte: string) =>
    scout(db, [claude], async (_, options) => {
      const body = JSON.parse(String(options?.body))
      assert.equal(body.tool_choice.type, 'any')
      assert.equal(body.tools[0].max_uses, 2)
      assert.equal(body.tools[0].allowed_domains, undefined)
      const reply = { parecer: 'certa', motivo: 'Ok.', fonte, certo: '', explicacao: 'Batida.' }
      return Response.json({
        stop_reason: 'end_turn',
        content: [
          { type: 'text', text: 'Vou pesquisar.' },
          { type: 'server_tool_use' },
          { type: 'web_search_tool_result', content: [{ url: 'https://real.com.br/' }] },
          { type: 'text', text: JSON.stringify(reply) },
        ],
        usage: {
          input_tokens: 1000,
          output_tokens: 100,
          server_tool_use: { web_search_requests: 1 },
        },
      })
    })!
  const word = (fonte: string) =>
    scout(db, [claude], async (_, options) => {
      const body = JSON.parse(String(options?.body))
      assert.equal(body.tools[0].max_uses, 1)
      assert.ok(body.tools[0].allowed_domains.includes('dicionarioinformal.com.br'))
      assert.ok(body.output_config.format.schema.required.includes('fonte'))
      const reply = {
        status: 'ok',
        traducao: 'Enjoada',
        explicacao: 'Quem enjoou de uma comida.',
        outro: '',
        uf: 'RS',
        fonte,
      }
      return Response.json({
        stop_reason: 'end_turn',
        content: [
          { type: 'server_tool_use' },
          { type: 'web_search_tool_result', content: [{ url: 'https://real.com.br/' }] },
          { type: 'text', text: JSON.stringify(reply) },
        ],
        usage: {
          input_tokens: 1000,
          output_tokens: 100,
          server_tool_use: { web_search_requests: 1 },
        },
      })
    })!.explain(q('Zumbrecada'))
  const found = await word('https://real.com.br/')
  assert.deepEqual([found.translation, found.origin, found.uncertain], ['Enjoada', 'auto', false])
  // Sentido sem uma página real continua sendo palpite.
  assert.equal((await word('https://inventada.com/')).uncertain, true)
  const start = await spent()
  assert.equal((await answer('https://real.com.br/').verify(novel)).source, 'https://real.com.br/')
  assert.equal((await spent()) - start, 1000 * 100 + 100 * 500 + 10_000_000)
  assert.equal((await answer('https://inventada.com/').verify(novel)).source, '')
})
