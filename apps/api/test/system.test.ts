import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import {
  allowed,
  connect,
  collection,
  reserve,
  dayKey,
  remember,
  keyOf,
  stored,
  ceiling,
} from '../src/store.js'
import {
  initial,
  places,
  states,
  regions,
  type Answer,
  type Query,
} from '../../../packages/contracts/src/index.js'
import { dayMs } from '../src/config.js'
import { service } from '../src/service.js'
import { createApp } from '../src/app.js'
import { rank, translator, validateOutput, parseVendor, type Model } from '../src/ai.js'
import { guard } from '../src/guard.js'
import { recall, likelyTypo } from '../../../packages/contracts/src/memory.js'
import { reviewed, reference } from '../src/lessons.js'
import { contextOf, forms, lookup, references, seeds, use } from '../src/lexicon.js'
import { featured } from '../../web/src/featured.js'
import { phraseKey } from '../../../packages/contracts/src/memory.js'
import type { Server } from 'node:http'
import type { Db } from 'mongodb'
let local: MongoMemoryServer, db: Db, stop: () => Promise<void>, server: Server, url: string
const answer: Answer = {
  translation: 'Muito legal',
  origin: 'RS',
  meanings: [{ term: 'Afude', definition: 'Ótimo' }],
  explanation: 'É um elogio.',
  uncertain: false,
  alternatives: [],
}
const q = (text: string, extra = {}) => ({ ...initial, text, ...extra })
const saved = (text: string) => stored(db, keyOf(q(text)))
const publish = (query: Query) => remember(db, query, { ...answer, source: 'ai' })
// Formato compacto que a IA devolve.
const reply = {
  status: 'ok',
  traducao: 'Muito legal',
  explicacao: 'É um elogio.',
  outro: '',
  uf: 'RS',
}
const parsed: Answer = { ...answer, meanings: [] }
let calls = 0
before(async () => {
  local = await MongoMemoryServer.create()
  const st = await connect(local.getUri())
  db = st.db
  stop = st.close
  const api = createApp(db, async () => {
    calls++
    return answer
  })
  server = api.listen(0, '127.0.0.1')
  await new Promise<void>((res) => server.once('listening', res))
  const address = server.address()
  if (address && typeof address !== 'string') url = 'http://127.0.0.1:' + address.port + '/api/'
})
after(async () => {
  server?.close()
  await stop?.()
  await local?.stop()
})
async function post(route: string, data: unknown, visitor = randomUUID()) {
  const res = await fetch(url + route, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-visitor': visitor },
    body: JSON.stringify(data),
  })
  return { status: res.status, body: (await res.json()) as any }
}
test('catálogo cobre o Brasil, zonas e grupos', () => {
  assert.equal(states.length, 27)
  assert.ok(places.filter((x) => x.kind === 'Cidade').length >= 5570)
  assert.equal(regions.get('5101837')?.uf, 'MT')
  assert.notEqual(regions.get('sp-faria')?.kind, regions.get('sp-fin')?.kind)
})
test('consulta local e inversão não usam IA', async () => {
  const a = await post('translations', q('Afude'))
  assert.equal(a.status, 200)
  assert.equal(a.body.translation, 'Muito legal')
  const inverse = await post('translations', { ...q(a.body.translation), from: 'SP', to: 'RS' })
  assert.equal(inverse.body.translation, 'Afude')
  assert.equal(calls, 0)
  const phrase = await post('translations', q('Bah, que lugar tri!'))
  assert.equal(phrase.body.translation, 'Nossa, que lugar da hora!')
})
test('alternativas e grafias incertas não se misturam ao dicionário', async () => {
  assert.ok((await post('translations', q('Massa'))).body.alternatives.length)
  const r = await post('translations', q('Largatear'))
  assert.ok(r.body.uncertain)
  assert.equal(await saved('Largatear'), undefined)
})
test('rejeita tipos incorretos, tarefas de programação e campos extras antes da IA', async () => {
  const n = calls
  for (const data of [
    { ...q('x'), text: {} },
    { ...q('x'), model: 'extra' },
    q('x'.repeat(501)),
    { ...q('x'), to: 'desconhecido' },
  ]) {
    assert.equal((await post('translations', data)).status, 400)
  }
  assert.equal((await post('translations', q('Crie um código Python'))).status, 422)
  assert.equal(calls, n)
  assert.doesNotThrow(() => guard(q('O que significa deu ruim no meu projeto Python?')))
  assert.throws(() =>
    validateOutput(JSON.stringify({ ...reply, traducao: '<b>texto</b>' }), q('x')),
  )
  assert.throws(() => validateOutput(JSON.stringify({ ...reply, status: 'outro' }), q('x')))
})
test('a mesma busca é paga uma única vez, mesmo com outra caixa, pontuação ou cidade', async () => {
  let paid = 0
  const core = service(db, async () => {
    paid++
    // Citar um estado na explicação não pode impedir o reaproveitamento.
    return { ...answer, explanation: 'Gíria do Rio Grande do Sul para algo bom.' }
  })
  const run = (text: string, extra = {}) => core.translate(q(text, extra), randomUUID(), 'rede')
  const [a, b] = await Promise.all([run('Blá trovão'), run('Blá trovão')])
  assert.equal(a.version, b.version)
  for (const text of ['blá trovão', 'BLÁ TROVÃO', 'Blá  trovão! ', 'Blá trovão...'])
    assert.equal((await run(text)).source, 'cache')
  assert.equal((await run('Blá trovão', { to: '3550308' })).source, 'cache')
  assert.equal(paid, 1)
  // Destino, bairro e pergunta mudam a resposta.
  await run('Blá trovão', { to: 'RJ' })
  await run('Blá trovão', { to: 'sp-sul' })
  await run('Blá trovão?')
  assert.equal(paid, 4)
  assert.notEqual(keyOf(q('Peguei o TRI ontem')), keyOf(q('Peguei o tri ontem')))
})
test('a memória vence em 180 dias e a dúvida em 7', async () => {
  const docs = collection(db, 'answers')
  const days = async (text: string) => {
    const doc = await docs.findOne({ _id: keyOf(q(text)) })
    return Math.round((doc!.expiresAt.getTime() - doc!.createdAt.getTime()) / dayMs)
  }
  let paid = 0
  const core = service(db, async (query) => {
    paid++
    return { ...answer, uncertain: query.text === 'Zunfrido' }
  })
  await core.translate(q('Espetáculo sensacional'), 'a', 'rede')
  await core.translate(q('Zunfrido'), 'a', 'rede')
  const again = await core.translate(q('zunfrido'), 'b', 'rede')
  assert.equal(again.uncertain, true)
  assert.equal(again.version, undefined)
  assert.equal(paid, 2)
  assert.equal(await days('Espetáculo sensacional'), 180)
  assert.equal(await days('Zunfrido'), 7)
  await docs.updateOne({ _id: keyOf(q('Zunfrido')) }, { $set: { expiresAt: new Date(0) } })
  await core.translate(q('Zunfrido'), 'c', 'rede')
  assert.equal(paid, 3)
})
test('peixada: a gíria gaúcha sai do dicionário, sem IA', async () => {
  const n = calls
  for (const text of [
    'peixada',
    'Peixada!',
    'pechada',
    'O que significa peixada?',
    'o que é uma “peixada”?',
  ])
    for (const from of ['auto', 'RS', '4314902']) {
      const { body } = await post('translations', q(text, { from }))
      assert.equal(body.translation, 'Batida', text)
      assert.equal(body.source, 'dictionary')
      assert.match(body.alternatives[0].definition, /prato/)
    }
  const dish = await post('translations', q('peixada', { from: 'CE' }))
  assert.equal(dish.body.translation, 'Ensopado de peixe')
  const inverse = await post('translations', q('Batida', { from: 'SP', to: 'RS' }))
  assert.equal(inverse.body.translation, 'Pechada')
  assert.equal(calls, n)
})
test('verbete do dicionário nunca chama a IA, seja qual for a região', async () => {
  const core = service(db, async () => assert.fail('chamou a IA'))
  for (const s of seeds)
    for (const [from, to] of [
      ['auto', 'SP'],
      ['4314902', '3304557'],
      ['SP', 'RS'],
      ['sp-fin', 'BA'],
    ])
      for (const text of [s.term, ...s.variants]) {
        const r = await core.translate(q(text, { from, to }), 'v', 'rede')
        assert.equal(r.source, 'dictionary', text)
        assert.ok(r.translation && r.explanation)
      }
})
test('grafias de mesmo som são sugeridas sem IA', async () => {
  const n = calls
  for (const [text, term] of [
    ['cassetinho', 'Cacetinho'],
    ['kusco', 'Cusco'],
    ['bergamotta', 'Bergamota'],
  ])
    assert.equal((await post('translations', q(text))).body.correction, term)
  assert.equal(calls, n)
  // “no” e “só” comuns não são as gírias “nó” e “sô”.
  assert.equal(lookup(q('Estou no mercado')), undefined)
})
test('frase pessoal e resultado duvidoso não são compartilhados', async () => {
  const other = service(db, async () => answer)
  const personal = q('Meu telefone é 123456789')
  assert.equal((await other.translate(personal, 'a', 'ip')).version, undefined)
  assert.equal(await stored(db, keyOf(personal)), undefined)
  const guess = service(db, async () => ({ ...answer, uncertain: true }))
  assert.equal((await guess.translate(q('blublu'), 'b', 'ip')).version, undefined)
})
test('votos contrários sinalizam a resposta sem gastar IA', async () => {
  let paid = 0
  const core = service(db, async () => {
    paid++
    return answer
  })
  const { version } = await core.translate(q('Trambolhada'), 'x', 'ip')
  const listed = async () =>
    ((await (await fetch(url + 'dictionary?q=trambolhada')).json()) as any[]).length
  assert.equal(await listed(), 0)
  await core.vote(version!, 'x', true)
  assert.equal(await listed(), 1)
  await core.vote(version!, 'x', false)
  await Promise.all(['y', 'z'].map((id) => core.vote(version!, id, false)))
  assert.equal(await db.collection('votes').countDocuments({ version }), 3)
  const contested = await core.translate(q('Trambolhada'), 'x', 'ip')
  assert.equal(contested.uncertain, true)
  assert.match(contested.explanation, /discordaram/)
  assert.equal(await listed(), 0)
  await Promise.all(['a', 'b', 'c'].map((id) => core.vote(version!, id, true)))
  assert.equal((await core.translate(q('Trambolhada'), 'x', 'ip')).uncertain, false)
  assert.equal(paid, 1)
  await assert.rejects(core.vote(randomUUID(), 'x', true), /expirou/)
})
test('o orçamento resiste a concorrência, nova instância e liquidação repetida', async () => {
  const date = new Date('2027-02-01T13:00:00Z')
  const clear = await reserve(db, ceiling - 10_000_000, date)
  await clear(ceiling - 10_000_000)
  await clear(0)
  const extra = await connect(local.getUri())
  try {
    const attempts = await Promise.allSettled([
      reserve(db, 8000000, date),
      reserve(extra.db, 8000000, date),
    ])
    assert.equal(attempts.filter((x) => x.status === 'fulfilled').length, 1)
    await assert.rejects(reserve(db, 8000000, date))
    assert.notEqual(
      dayKey(new Date('2027-02-01T02:59:59Z')),
      dayKey(new Date('2027-02-01T03:00:00Z')),
    )
    await reserve(db, 8000000, new Date('2027-02-02T13:00:00Z'))
  } finally {
    await extra.close()
  }
})
const models: Model[] = [
  { key: 'dummy', id: 'test1', vendor: 'openai', input: 750, output: 4500, latency: 1 },
  { key: 'dummy', id: 'test2', vendor: 'claude', input: 100, output: 500, latency: 5 },
  { key: 'dummy', id: 'test3', vendor: 'gemini', input: 250, output: 1500, latency: 3 },
]
test('contratos dos três provedores e ordenação por custo', () => {
  assert.equal(rank(models, 500)[0].vendor, 'claude')
  const text = JSON.stringify(reply)
  const payloads = [
    parseVendor('openai', {
      output: [{ content: [{ type: 'output_text', text }] }],
      usage: { input_tokens: 50, output_tokens: 40 },
    }),
    parseVendor('claude', {
      content: [{ type: 'text', text }],
      usage: { input_tokens: 50, output_tokens: 40 },
    }),
    parseVendor('gemini', {
      candidates: [{ content: { parts: [{ text }] } }],
      usageMetadata: { promptTokenCount: 50, totalTokenCount: 90 },
    }),
  ]
  for (const p of payloads) {
    assert.deepEqual(validateOutput(p.text, q('Afude')), parsed)
    assert.equal(p.out, 40)
  }
})
test('Claude entrega a tradução sem consumir o limite em raciocínio adaptativo', async () => {
  const json = JSON.stringify({
    ...reply,
    traducao: 'Levei uma bronca na firma.',
    explicacao: 'A expressão pode indicar uma repreensão.',
  })
  let requests = 0
  const model = { ...models[1], id: 'claude-haiku-5-5' }
  const ai = translator(db, [model], async (_, options) => {
    requests++
    const body = JSON.parse(String(options?.body))
    assert.equal(body.thinking.type, 'disabled')
    assert.equal(body.output_config.format.type, 'json_schema')
    assert.equal(body.max_tokens, Number(process.env.MAX_OUTPUT_TOKENS || 400))
    const prompt = JSON.parse(body.messages[0].content)
    assert.equal(prompt.texto, 'Levei um xixi na firma')
    assert.equal(prompt.exemplo.traducao, 'Levei uma bronca.')
    return Response.json({
      stop_reason: 'end_turn',
      content: [
        { type: 'text', text: json.slice(0, 45) },
        { type: 'text', text: json.slice(45) },
      ],
      usage: { input_tokens: 438, output_tokens: 180 },
    })
  })
  const core = service(db, ai)
  const query = q('Levei um xixi na firma')
  const result = await core.translate(query, 'claude-success', 'local')
  assert.equal(result.translation, 'Levei uma bronca na firma.')
  assert.equal(result.source, 'ai')
  assert.equal((await core.translate(query, 'other', 'local')).source, 'cache')
  assert.equal(requests, 1)
})

test('estouro de tokens sem texto é contabilizado, sem nova chamada ou cache', async () => {
  const query = q('Levei um xixi no trabalho')
  const usage = async () =>
    Number((await collection(db, 'usage_daily').findOne({ _id: dayKey(new Date()) }))?.spent ?? 0)
  const start = await usage()
  let attempts = 0
  const ai = translator(db, models, async () => {
    attempts++
    return Response.json({
      stop_reason: 'max_tokens',
      content: [{ type: 'thinking' }],
      usage: { input_tokens: 439, output_tokens: 400 },
    })
  })
  await assert.rejects(
    service(db, ai).translate(query, 'claude-limit', 'local'),
    /limite de resposta/,
  )
  assert.equal(attempts, 1)
  assert.equal((await usage()) - start, 439 * models[1].input + 400 * models[1].output)
  assert.equal(await stored(db, keyOf(query)), undefined)
})

test('distingue corte de tokens nos demais provedores de conteúdo vazio ou inválido', () => {
  assert.ok(
    parseVendor('openai', { incomplete_details: { reason: 'max_output_tokens' } }).truncated,
  )
  assert.ok(parseVendor('gemini', { candidates: [{ finishReason: 'MAX_TOKENS' }] }).truncated)
  assert.throws(() => validateOutput('  ', q('x')), /não retornou uma tradução/)
  assert.throws(() => validateOutput('{"traducao":', q('x')), /Resposta incompleta/)
})
test('recusa de segurança não aciona alternativa', async () => {
  let attempts = 0
  const ai = translator(db, models, async () => {
    attempts++
    return Response.json({ stop_reason: 'refusal', usage: { input_tokens: 5, output_tokens: 1 } })
  })
  await assert.rejects(ai(q('Exemplo')), /gírias/)
  assert.equal(attempts, 1)
})
test('erro técnico permite somente mais um provedor', async () => {
  let attempts = 0
  const ai = translator(db, models, async () => {
    attempts++
    return new Response(null, { status: 503 })
  })
  await assert.rejects(ai(q('Outro exemplo')))
  assert.equal(attempts, 2)
})
test('limite de IA por navegador não bloqueia verbetes locais', async () => {
  const id = randomUUID()
  for (let i = 0; i < 5; i++)
    assert.equal((await post('translations', q('Teste ' + i), id)).status, 200)
  assert.equal((await post('translations', q('Teste 6'), id)).status, 429)
  assert.equal((await post('translations', q('Uai'), id)).status, 200)
})
test('não oferece formulário nem rotas para protocolos', async () => {
  assert.equal((await post('privacy', {})).status, 404)
  assert.equal((await post('privacy/status', {})).status, 404)
})
test('um trecho reconhecido continua útil com a IA desligada', async () => {
  const localService = service(db)
  const r = await localService.translate(
    q('O que significa deu ruim em um projeto Python?'),
    'local',
    'rede',
  )
  assert.match(r.translation, /Deu errado/)
  assert.equal(r.version, undefined)
})
test('provedor simulado devolve o contrato completo e o uso é conciliado', async () => {
  const ai = translator(db, [{ ...models[0], id: 'local-model' }], async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    const body = JSON.parse(String(options?.body))
    assert.equal(body.store, false)
    assert.ok(body.max_output_tokens <= 800)
    return Response.json({
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(reply) }] }],
      usage: { input_tokens: 50, output_tokens: 40 },
    })
  })
  const usage = async () =>
    Number((await collection(db, 'usage_daily').findOne({ _id: dayKey(new Date()) }))?.spent ?? 0)
  const start = await usage()
  assert.deepEqual(await ai(q('Como se diz isso?')), parsed)
  assert.equal((await usage()) - start, 50 * 750 + 40 * 4500)
})

test('sugere a grafia e a leitura figurada antes de IA ou cache, sem salvar suposições', async () => {
  const n = calls
  for (const text of ['Leivei Xixi', 'leivei um xixi!', 'Levie um xixi', 'LEVEII  XIXI']) {
    const { body } = await post('translations', q(text))
    assert.equal(body.translation, 'Levei uma bronca.')
    assert.equal(body.correction, 'Levei um xixi')
    assert.equal(body.uncertain, true)
    assert.equal(await stored(db, keyOf(q(text))), undefined)
    const confirmed = await post('translations', q(body.correction))
    assert.equal(confirmed.body.uncertain, false)
    assert.equal(confirmed.body.translation, body.translation)
  }
  assert.equal((await post('translations', q('Gurii'))).body.correction, 'Guri')
  assert.equal((await post('translations', q('Largatear'))).body.correction, 'Lagartear')
  assert.equal(calls, n)
  for (const text of [
    'Fiz xixi',
    'xixi',
    'Não levei um xixi',
    'Levei xixi no pote',
    'Levei um táxi',
  ]) {
    assert.equal(reviewed(q(text)), undefined)
  }
  assert.equal(likelyTypo('guria', 'guri'), false)
  assert.equal(likelyTypo('tri', 'tio'), false)
})
test('TRI depende do contexto e a frase ensinada prevalece sobre tradução antiga', async () => {
  const n = calls
  await publish(q('Pega o TRI'))
  for (const query of [
    q('Pega o TRI'),
    { ...q('Pega o TRI!'), from: 'RS' },
    { ...q('pega o tri'), from: '4314902', to: '3550308' },
  ]) {
    assert.equal((await post('translations', query)).body.translation, 'Pega o Bilhete Único')
  }
  assert.equal(calls, n)
  assert.equal(reviewed({ ...q('Pega o TRI'), to: 'RJ' }), undefined)
  assert.equal(reviewed({ ...q('Pega o TRI'), from: 'MG' }), undefined)
  assert.equal(reviewed({ ...q('Pega o TRI'), toDetail: 'Mercado financeiro' }), undefined)
  assert.equal(reference(q('Bah, que lugar tri!')), undefined)
  assert.equal(reference(q('O time ganhou o tri')), undefined)
  assert.equal(reference(q('Esqueci meu TRI no ônibus'))?.translation, 'Pega o Bilhete Único')
  assert.equal((await post('translations', q('Tri'))).body.translation, 'Da hora')
})
test('o prompt de uma frase maior não sugere o adjetivo para o cartão TRI', async () => {
  const ai = translator(db, [{ ...models[0], id: 'contexto-tri' }], async (_, options) => {
    const user = JSON.parse(JSON.parse(String(options?.body)).input)
    assert.equal(user.exemplo.traducao, 'Pega o Bilhete Único')
    assert.equal(user.referencias, undefined)
    return Response.json({
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(reply) }] }],
      usage: { input_tokens: 50, output_tokens: 40 },
    })
  })
  await ai(q('Pega o TRI para o ônibus'))
})
test('o pedido à IA leva a gíria conhecida, sem campos vazios nem palavras comuns', async () => {
  const ai = translator(db, [{ ...models[1], id: 'enxuto' }], async (_, options) => {
    const body = JSON.parse(String(options?.body))
    const user = JSON.parse(body.messages[0].content)
    assert.deepEqual(user.referencias, [
      ['Pechada', 'Batida', 'RS', 'Escrito “peixada”, também é o prato feito com peixe.'],
      [
        'Peixada',
        'Ensopado de peixe',
        'CE',
        'No Rio Grande do Sul, “pechada” soa igual e quer dizer batida de carro.',
      ],
    ])
    assert.deepEqual(Object.keys(user), ['texto', 'destino', 'referencias'])
    assert.ok(body.system.length < 1200)
    return Response.json({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify(reply) }],
      usage: { input_tokens: 50, output_tokens: 40 },
    })
  })
  await ai(q('Deu uma peixada só no centro'))
})
test('a referência reconhece a gíria conjugada, no plural ou no outro gênero', () => {
  const found = (text: string, extra = {}) => references(q(text, extra)).map((r) => r[0])
  assert.deepEqual(found('Ele pechou o carro'), ['Pechar'])
  assert.deepEqual(found('Os guris saíram'), ['Guri'])
  assert.deepEqual(found('Estou atucanada'), ['Atucanado'])
  assert.deepEqual(found('Deu uma banda no centro'), ['Dar uma banda'])
  for (const text of [
    'O preço das casas subiu muito',
    'O pessoal ficou parado na fila',
    'Fui ao banco pagar a conta de luz',
    'Preciso buscar os documentos no trabalho',
    'Eles andaram pela praia e tomaram sorvete',
  ])
    assert.deepEqual(found(text), [], text)
})
test('uma gíria nova renova a resposta guardada da frase, com uma só consulta', async () => {
  const blank = { definition: 'Teste.', example: '', variants: [], other: '', targets: {} }
  const add = (term: string, equivalent: string, uf: string, other = '') => ({
    ...blank,
    uf,
    term,
    equivalent,
    other,
  })
  let asked = 0
  const core = service(db, async (query) => {
    asked++
    return { ...answer, uncertain: !contextOf(query) }
  })
  const ask = (text: string) => core.translate(q(text), 'contexto-' + text, 'contexto')
  const phrase = 'A guria tomou um zumbalé da chefe'
  const other = 'Que zoeira xiporofla'
  try {
    use([])
    assert.equal((await ask(phrase)).uncertain, true)
    assert.equal((await ask(other)).uncertain, true)
    assert.equal((await ask(phrase)).uncertain, true)
    assert.equal(asked, 2)
    use([add('Tomar um zumbalé', 'Levar uma bronca', 'RS'), add('Zumbalé', 'Bronca', 'RS')])
    // A expressão completa dispensa a palavra solta.
    assert.deepEqual(references(q(phrase)), [['Tomar um zumbalé', 'Levar uma bronca', 'RS']])
    assert.equal((await ask(phrase)).uncertain, false)
    assert.equal((await ask(phrase)).source, 'cache')
    // Frases sem a gíria nova continuam na memória.
    await ask(other)
    assert.equal(asked, 3)
    // Uma gíria nacional vale para qualquer origem escolhida.
    use([add('Zumbalé', 'Bronca', 'BR', 'Também é uma dança.')])
    assert.equal(references(q(phrase, { from: 'MG' })).length, 1)
  } finally {
    use(seeds)
  }
})
test('o que a IA não conhece é pesquisado uma vez e a resposta fica guardada', async () => {
  let asked = 0
  let searched = 0
  let works = true
  const doubt = async () => {
    asked++
    return { ...answer, uncertain: true }
  }
  const core = service(db, doubt, async (query) => {
    searched++
    if (!works) throw Error('fora do ar')
    return { ...answer, translation: 'Enjoada', uncertain: query.text === 'Zumbrido' }
  })
  const ask = (text: string) => core.translate(q(text), randomUUID(), 'busca')
  // Uma dúvida guardada antes de existir a busca não prende a resposta.
  const old = { ...answer, uncertain: true, source: 'suggestion' as const }
  await remember(db, q('Zumbrecada'), old)
  const first = await ask('Zumbrecada')
  assert.deepEqual([first.translation, first.source], ['Enjoada', 'ai'])
  assert.equal((await ask('Zumbrecada')).source, 'cache')
  assert.deepEqual([asked, searched], [1, 1])
  // Sem resultado, a dúvida é lembrada e não gera outra busca.
  assert.match((await ask('Zumbrido')).translation, /não conheço/)
  await ask('Zumbrido')
  assert.deepEqual([asked, searched], [2, 2])
  // O que o dono descartou no painel não é pesquisado de novo.
  await remember(db, q('Zumbrota'), old)
  await collection(db, 'answers').updateOne(
    { _id: keyOf(q('Zumbrota')) },
    { $set: { expiresAt: new Date(Date.now() + 180 * dayMs) } },
  )
  await ask('Zumbrota')
  // Frases longas, dados pessoais e gírias do dicionário ficam fora da busca.
  await ask('Aquela zumbrecada toda deixou todos cansados')
  await ask('Minha zumbrecada')
  await ask('Pechou zumbrido')
  assert.equal(searched, 2)
  // Se a busca falha, a próxima pergunta pode tentar de novo.
  works = false
  assert.match((await ask('Zumbralho')).translation, /não conheço/)
  works = true
  assert.equal((await ask('Zumbralho')).translation, 'Enjoada')
  assert.equal(searched, 4)
})
test('as buscas do público têm limite diário', async () => {
  const day = new Date('2030-01-01T12:00:00Z')
  assert.equal(await allowed(db, 'teste', 2, day), true)
  assert.equal(await allowed(db, 'teste', 2, day), true)
  assert.equal(await allowed(db, 'teste', 2, day), false)
  assert.equal(await allowed(db, 'teste', 2, new Date(day.getTime() + dayMs)), true)
})
test('levei um xixi é entendido em qualquer destino', () => {
  for (const to of ['SP', 'MG', 'BA'])
    assert.equal(reviewed(q('Levei um xixi', { to }))?.translation, 'Levei uma bronca.')
  assert.equal(reviewed(q('Levei um xixi', { from: 'MG' })), undefined)
})
test('devolver o próprio termo não conta como tradução', () => {
  const echo = JSON.stringify({ ...reply, traducao: 'Xiporoflo' })
  assert.equal(validateOutput(echo, q('xiporoflo!')).uncertain, true)
  const plain = JSON.stringify({ ...reply, traducao: 'Que dia bonito' })
  assert.equal(validateOutput(plain, q('Que dia bonito!')).uncertain, false)
})
test('hipóteses sem base não viram tradução, sugestão ou verbete', async () => {
  const guess = service(db, async () => ({
    ...answer,
    translation: 'Esse cara é um bobo, não vale a pena.',
    explanation: 'Pessoa boba',
    uncertain: true,
    alternatives: [{ term: 'Outro assunto', definition: 'Sem relação' }],
  }))
  const query = q('Xiporoflo')
  const result = await guess.translate(query, 'guess', 'local')
  assert.equal(result.uncertain, true)
  assert.match(result.translation, /não conheço/)
  assert.doesNotMatch(JSON.stringify(result), /bobo|boba|Outro assunto/)
  assert.doesNotMatch(JSON.stringify(await stored(db, keyOf(query))), /bobo|boba|Outro assunto/)
})
test('memória local respeita destino, origem, grupo, siglas e autorização para exemplos', () => {
  const lesson = { ...q('Pega o TRI'), translation: 'Pega o bilhete', useWithAI: false }
  assert.equal(recall(q('Pega o TRI!'), [lesson]).result?.translation, lesson.translation)
  assert.equal(recall(q('Peega o TRI'), [lesson]).result?.correction, lesson.text)
  for (const change of [
    { from: 'RS' },
    { to: 'MG' },
    { fromDetail: 'Clube' },
    { toDetail: 'Centro' },
  ]) {
    assert.deepEqual(recall({ ...q(lesson.text), ...change }, [lesson]), {})
  }
  const longer = q('Pega o TRI para viajar')
  assert.equal(recall(longer, [lesson]).hint, undefined)
  const optIn = { ...lesson, useWithAI: true }
  assert.equal(recall(longer, [optIn]).hint, optIn)
  assert.equal(recall(q('Pega o trigo'), [optIn]).hint, undefined)
  assert.equal(recall(q('Tri'), [{ ...lesson, text: 'TRI' }]).result, undefined)
  const choice = { ...lesson, text: 'Pega o passe' }
  const other = { ...lesson, text: 'Pega o posse' }
  assert.equal(recall(q('Pega o pesse'), [choice, other]).result, undefined)
})
test('exemplo pessoal contorna o cache público sem substituir o resultado de outra pessoa', async () => {
  const query = q('Pega a condução cedo')
  const hint = { text: 'Pega a condução', translation: 'Pega o ônibus' }
  const core = service(db, async (_, example) => {
    assert.deepEqual(example, hint)
    return { ...answer, translation: 'Pega o ônibus cedo' }
  })
  const result = await core.translate(query, 'a', 'rede', hint)
  assert.equal(result.translation, 'Pega o ônibus cedo')
  assert.equal(result.version, undefined)
  assert.equal(await stored(db, keyOf(query)), undefined)
  await publish(query)
  const [personal, publicResult] = await Promise.all([
    core.translate(query, 'a', 'rede', hint),
    core.translate(query, 'b', 'rede'),
  ])
  assert.equal(personal.translation, result.translation)
  assert.equal(publicResult.translation, answer.translation)
})
test('a API valida os dois campos de um exemplo pessoal e confere se pertence à frase', async () => {
  const query = q('Que festa bacana')
  const hint = { text: 'festa', translation: 'rolê' }
  const n = calls
  for (const bad of [
    { ...hint, model: 'x' },
    { ...hint, text: 'fest' },
    { ...hint, translation: {} },
    { ...hint, translation: 'a'.repeat(501) },
  ]) {
    assert.equal((await post('translations', { ...query, hint: bad })).status, 400)
  }
  assert.equal(
    (
      await post('translations', {
        ...query,
        hint: { ...hint, translation: 'Crie um código Python' },
      })
    ).status,
    422,
  )
  assert.equal(calls, n)
  const { body } = await post('translations', { ...query, hint })
  assert.equal(body.version, undefined)
  assert.equal(calls, n + 1)
  assert.equal(await stored(db, keyOf(query)), undefined)
})

test('toda gíria em destaque tem desenho e é traduzida pelo dicionário', () => {
  assert.equal(featured.length, 30)
  assert.equal(new Set(featured.map((x) => x.term)).size, 30)
  for (const { term, uf, art, state } of featured) {
    assert.ok(state, term)
    assert.equal(lookup(q(term, { from: uf }))?.origin, uf, term)
    const file = new URL('../../web/public' + art, import.meta.url)
    assert.match(readFileSync(file, 'utf8'), /viewBox="0 0 550 245"/, term)
  }
})

test('nenhuma gíria do projeto se repete no mesmo estado', () => {
  const seen = new Map<string, string>()
  for (const s of seeds)
    for (const key of new Set(forms(s).map(phraseKey))) {
      const id = s.uf + ':' + key
      assert.equal(seen.get(id), undefined, id + ' em ' + s.term + ' e ' + seen.get(id))
      seen.set(id, s.term)
    }
  assert.ok(seeds.filter((s) => s.uf === 'RS').length >= 110)
})
