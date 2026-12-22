import { clean, type Lesson, type Query, type Result } from './index.js'

export const phraseKey = (text: string) =>
  clean(text)
    .replace(/’/g, "'")
    .replace(/^[“"‘']+|[”"’'!.,?;:]+$/g, '')
    .trim()

// Uma só edição em uma palavra. Evita aproximar siglas, palavras curtas e
// frases com palavras extras, em especial negações.
function oneEdit(a: string, b: string, anchored: boolean) {
  if (a.length > b.length) [a, b] = [b, a]
  if (a.length < 4 || b.length - a.length > 1 || !/^[a-z]+$/.test(a + b)) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (!i) return false
  if (a.length !== b.length) {
    const repeated = b[i] === b[i - 1]
    return (repeated || a.length >= (anchored ? 4 : 5)) && a.slice(i) === b.slice(i + 1)
  }
  if (a.slice(i + 1) === b.slice(i + 1)) return a.length >= (anchored ? 5 : 7)
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
}

export function likelyTypo(input: string, original: string) {
  const words = phraseKey(input).split(' '),
    target = phraseKey(original).split(' ')
  if (words.length !== target.length) return false
  const changed = words.findIndex((w, i) => w !== target[i])
  return (
    changed >= 0 &&
    words.every((w, i) => i === changed || w === target[i]) &&
    oneEdit(
      words[changed],
      target[changed],
      words.some((w, i) => i !== changed && w.length >= 3),
    )
  )
}

export function containsExpression(text: string, expression: string) {
  const tokens = (s: string) => clean(s).match(/[\p{L}\p{N}]+/gu) ?? []
  const words = tokens(text),
    part = tokens(expression)
  if (!part.length || part.length >= words.length) return false
  if (part.length === 1 && /^\p{Lu}{2,}$/u.test(expression.trim()))
    return text.match(/[\p{L}\p{N}]+/gu)?.includes(expression.trim()) ?? false
  return (' ' + words.join(' ') + ' ').includes(' ' + part.join(' ') + ' ')
}

function sameContext(a: Query, b: Query) {
  return (
    a.from === b.from &&
    a.to === b.to &&
    clean(a.fromDetail) === clean(b.fromDetail) &&
    clean(a.toDetail) === clean(b.toDetail)
  )
}

export function sameLesson(a: Query, b: Query) {
  const key = (s: string) =>
    /^\p{Lu}{2,}[!?.]*$/u.test(s.trim()) ? phraseKey(s).toUpperCase() : phraseKey(s)
  return sameContext(a, b) && key(a.text) === key(b.text)
}

export function recall(q: Query, lessons: Lesson[]): { result?: Result; hint?: Lesson } {
  const local = lessons.filter((x) => sameContext(q, x))
  const exact = local.find((x) => sameLesson(q, x))
  const near = exact ? [] : local.filter((x) => likelyTypo(q.text, x.text))
  const found = exact ?? (near.length === 1 ? near[0] : undefined)
  if (found)
    return {
      result: {
        source: 'personal',
        translation: found.translation,
        origin: q.from,
        explanation: 'Você ensinou esta tradução para as regiões e o contexto selecionados.',
        meanings: [],
        alternatives: [],
        uncertain: !exact,
        correction: exact ? undefined : found.text,
      },
    }
  const hint = local
    .filter((x) => x.useWithAI && containsExpression(q.text, x.text))
    .sort((a, b) => b.text.length - a.text.length)[0]
  return hint ? { hint } : {}
}
