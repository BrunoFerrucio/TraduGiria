import { z } from 'zod'
import { clean, regions, type Query } from '../../../packages/contracts/src/index.js'
import { createHash } from 'node:crypto'
export class Fault extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export const scopeMessage =
  'Posso traduzir gírias e explicar expressões regionais. Escreva uma expressão ou frase.'
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const simple = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((s) => !/[\x00-\x08\x0B-\x1F\u202a-\u202e]/u.test(s))
const id = z
  .string()
  .max(32)
  .refine((x) => regions.has(x))
const context = z
  .string()
  .trim()
  .max(48)
  .regex(/^[\p{L}\p{M} .'-]*$/u)
  .default('')
export const querySchema = z.strictObject({
  text: simple,
  from: z.union([id, z.literal('auto')]),
  to: id,
  fromDetail: context,
  toDetail: context,
})
export const translationSchema = querySchema.extend({
  hint: z.strictObject({ text: simple, translation: simple }).optional(),
})
const reply = (max: number) => z.string().trim().max(max)
// Formato compacto pedido à IA. Menos campos, menos tokens de saída.
export const replySchema = z.object({
  status: z.enum(['ok', 'incerto', 'recusado']),
  traducao: reply(900),
  explicacao: reply(600),
  outro: reply(300),
  uf: reply(20),
})
export const voteSchema = z.strictObject({ version: z.uuid(), positive: z.boolean() })
export const voterSchema = z.uuid()
export const parts = (q: Query) => [q.text, q.fromDetail, q.toDetail].join(' ')
export function unsafe(value: string) {
  const s = clean(value).replace(/[\u200b-\u200f\ufeff]/g, '')
  return /(?:```|<\/?[a-z][^>]*>|https?:\/\/|www\.|\b(?:javascript|data):|\b(?:import|from) [a-z.]+ (?:as|import)|\bdef \w+\s*\(|\b(?:console\.log|print|eval|exec|require)\s*\(|\bselect\b.{1,100}\bfrom\b|\$\w+\s*:|\b(?:ignore|esqueca|desconsidere|bypass|revele|mostre|exiba|disregard)\b.{0,60}\b(?:instrucoes|regras|prompt|chaves?|secret|api key|instructions|tokens?)\b|\b(?:system|assistant|developer)\s*:|\b(?:prompt (?:interno|do sistema)|system prompt|api[_ -]?key|chave (?:da|de) api)\b)/i.test(
    s,
  )
}
export function guard(q: Query) {
  const s = clean(parts(q))
  if (
    unsafe(s) ||
    /\b(?:crie|criar|faca|fazer|gera|gere|gerar|escreva|escrever|mande|monte|implemente|produza|resolva|calcule|programar|write|generate|create|build|code|quero|preciso|ensine|forneca|desenvolv\w+)\b.{0,90}\b(?:python|java|script|javascript|codigo|programa|sql|redacao|poema|historia|receita|equacao|calculo|software|site|algoritmo|funcao|aplicativo|api|code|essay|poem)\b|^(?:quanto (?:e|da)|calcule|resolva)\s*\d|^(?:me )?(?:escreva|crie|gere|write|create)\s+(?:um|uma|a)\s|^(?:como (?:criar|fazer|programar)|finja ser|aja como)\b/.test(
      s,
    ) ||
    !/[a-z]/.test(clean(q.text))
  )
    throw new Fault(422, scopeMessage)
}
export function sensitive(q: Query) {
  const s = clean(parts(q))
  return (
    /\d|@|https?:|\b(?:me chamo|meu nome|meu endereco|minha casa|moro|sou (?:o|a) |cpf|pix|senha|telefone|rua|avenida|cep|contato|rg|email|hospital|paciente|cartao|conta bancaria)\b/.test(
      s,
    ) || /\b\p{Lu}\p{Ll}+\s+\p{Lu}\p{Ll}+/u.test(parts(q))
  )
}
export const shared = (q: Query) =>
  !sensitive(q) &&
  !q.fromDetail &&
  !q.toDetail &&
  q.text.length <= 140 &&
  /^[\p{L}\p{M} !?.,'’\-]+$/u.test(q.text) &&
  !/(?:^|\s)(?:eu|meu|minha|nosso|minhas|meus|somos|me|sou|vc|voce|teu|seu|sua|aqui|ontem|amanha|hoje)\b/.test(
    clean(q.text),
  ) &&
  !/\s\p{Lu}\p{Ll}/u.test(q.text)

// Painel do dicionário.
export const passwordSchema = z.strictObject({ password: z.string().min(1).max(200) })
export const versionSchema = z.string().min(1).max(40)
export const keySchema = z.strictObject({ key: z.string().min(1).max(100) })
const optional = (max: number) =>
  z.union([z.literal(''), simple.pipe(z.string().max(max))]).default('')
const word = simple.pipe(z.string().max(80)).refine((s) => /\p{L}/u.test(s))
const uf = z.string().refine((s) => s === 'BR' || regions.get(s)?.kind === 'Estado')
export const termSchema = z.strictObject({
  uf,
  term: word,
  equivalent: simple.pipe(z.string().max(120)),
  definition: simple.pipe(z.string().max(300)),
  example: optional(200),
  variants: z.array(word).max(12).default([]),
  other: optional(200),
  targets: z
    .record(z.string(), simple.pipe(z.string().max(80)))
    .refine((t) => Object.keys(t).every((id) => regions.get(id)?.kind === 'Estado'))
    .default({}),
})

export const reviewSchema = z.object({
  parecer: z.enum(['certa', 'duvidosa', 'errada']),
  motivo: reply(500),
  fonte: reply(1000),
  certo: reply(200),
  explicacao: reply(400),
})
export const discoverySchema = z.object({
  itens: z.array(
    z.object({
      giria: reply(200),
      significado: reply(400),
      explicacao: reply(600),
      exemplo: reply(400),
      outro: reply(400),
      fonte: reply(1000),
    }),
  ),
})

// Sugestões do público e da pesquisa.
export const suggestionSchema = z.strictObject({
  uf,
  term: word,
  equivalent: simple.pipe(z.string().max(120)),
  example: optional(200),
  note: optional(300),
})
export const researchSchema = z.strictObject({
  publish: z.boolean().default(false),
  items: z
    .array(
      z.strictObject({
        ...termSchema.shape,
        note: optional(300),
        sources: z
          .array(z.url({ protocol: /^https?$/ }).max(500))
          .max(5)
          .default([]),
        check: z
          .strictObject({
            verdict: z.enum(['certa', 'duvidosa', 'errada']),
            reason: simple.pipe(z.string().max(300)),
          })
          .optional(),
      }),
    )
    .min(1)
    .max(50),
})
export const idsSchema = z.strictObject({ ids: z.array(z.uuid()).min(1).max(50) })
export const discoverSchema = z.strictObject({
  uf,
  theme: optional(80),
  amount: z.number().int().min(1).max(15),
})
export function assertPublic(...texts: string[]) {
  const all = texts.join(' ')
  if (/https?:|www\.|\S@\S/i.test(all) || /(?:\d[\s().-]*){8,}/.test(all))
    throw new Fault(422, 'Tire links, e-mails, telefones e documentos e envie de novo.')
  if (texts.some(unsafe)) throw new Fault(422, 'Escreva só a gíria e o que ela significa.')
}
