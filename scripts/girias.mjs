// Lista, confere e envia gírias para o painel. As senhas são lidas do .env e nunca exibidas.
import { config } from 'dotenv'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

config({ path: resolve(import.meta.dirname, '../.env'), quiet: true })
const { env } = process
const help = `Uso: npm run girias -- <comando> [opções]

  existentes [UF]          lista as gírias que o site já conhece
  conferir <arquivo.json>  mostra o que é novo, sem enviar nada
  enviar <arquivo.json>    envia para a fila de Sugestões do painel

  --destino local | plataforma | ambos   padrão: local
  --publicar                             pula a fila e publica direto`

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf('--' + name)
  return i < 0 ? undefined : args.splice(i, 2)[1]
}
const publish = args.includes('--publicar') && !!args.splice(args.indexOf('--publicar'), 1)
const wanted = flag('destino') ?? 'local'
const [command, target] = args

const places = {
  local: { url: `http://127.0.0.1:${env.PORT || 3001}`, password: env.ADMIN_PASSWORD },
  plataforma: {
    url: env.PLATAFORMA_URL?.replace(/\/$/, ''),
    password: env.PLATAFORMA_ADMIN_PASSWORD || env.ADMIN_PASSWORD,
  },
}
function stop(message) {
  console.error(message)
  process.exit(1)
}
function destinations() {
  const names = wanted === 'ambos' ? ['local', 'plataforma'] : [wanted]
  for (const name of names) {
    if (!places[name]) stop(`Destino desconhecido: ${name}.\n\n${help}`)
    const { url } = places[name]
    if (!url) stop('Defina PLATAFORMA_URL no .env com o endereço público da API (https://…).')
    if (name === 'plataforma' && !url.startsWith('https://'))
      stop('PLATAFORMA_URL precisa começar com https://, para a senha não viajar aberta.')
  }
  return names
}
async function call(name, route, { token, body } = {}) {
  const response = await fetch(places[name].url + '/api/' + route, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  }).catch(() =>
    stop(
      name === 'local'
        ? 'A API local não respondeu. Rode "npm run dev" e tente de novo.'
        : 'A plataforma não respondeu. Confira PLATAFORMA_URL e tente de novo.',
    ),
  )
  const data = await response.json().catch(() => null)
  if (!response.ok) stop(`${name}: ${data?.error ?? 'erro ' + response.status}`)
  return data
}
const plain = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[!.,?;:]+$/, '')
    .trim()
function read() {
  if (!target) stop(help)
  let items
  try {
    items = JSON.parse(readFileSync(target, 'utf8'))
  } catch {
    stop(`Não consegui ler ${target} como JSON.`)
  }
  if (!Array.isArray(items) || !items.length) stop('O arquivo precisa ter uma lista de gírias.')
  for (const [i, x] of items.entries())
    for (const field of ['uf', 'term', 'equivalent', 'definition'])
      if (typeof x?.[field] !== 'string' || !x[field].trim())
        stop(`Item ${i + 1} (${x?.term ?? 'sem gíria'}): falta "${field}".`)
  return items
}
async function known(name) {
  const entries = await call(name, 'dictionary')
  return new Map(
    entries.flatMap((e) => [e.term, ...e.variants].map((form) => [e.uf + '|' + plain(form), e])),
  )
}

if (command === 'existentes') {
  const [name] = destinations()
  const entries = (await call(name, 'dictionary')).filter((e) => !target || e.uf === target)
  console.log(`${entries.length} gírias${target ? ' de ' + target : ''} (${name})`)
  console.log(entries.map((e) => [e.term, ...e.variants].join(' / ')).join('\n'))
} else if (command === 'conferir') {
  const items = read()
  for (const name of destinations()) {
    const have = await known(name)
    const fresh = items.filter((x) => !have.has(x.uf + '|' + plain(x.term)))
    console.log(`${name}: ${fresh.length} novas, ${items.length - fresh.length} já existentes`)
    for (const x of items) {
      const now = have.get(x.uf + '|' + plain(x.term))
      if (now) console.log(`  já existe: ${x.term} (${now.definition})`)
    }
  }
} else if (command === 'enviar') {
  const items = read()
  for (const name of destinations()) {
    const { password } = places[name]
    if (!password) stop('Defina ADMIN_PASSWORD no .env.')
    const { token } = await call(name, 'admin/session', { body: { password } })
    let added = 0
    for (let i = 0; i < items.length; i += 20) {
      const result = await call(name, 'admin/suggestions', {
        token,
        body: { publish, items: items.slice(i, i + 20) },
      })
      added += result.added.length
      for (const { term, reason } of result.skipped) console.log(`  pulada: ${term} (${reason})`)
    }
    console.log(`${name}: ${added} ${publish ? 'publicadas' : 'na fila de Sugestões'}`)
  }
} else console.log(help)
