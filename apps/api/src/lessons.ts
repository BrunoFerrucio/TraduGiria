import {
  regions,
  type Query,
  type Result,
  type Example,
  type Meaning,
} from '../../../packages/contracts/src/index.js'
import {
  containsExpression,
  likelyTypo,
  phraseKey,
} from '../../../packages/contracts/src/memory.js'

type ReviewedExample = Example & {
  from: string
  // Sem destino, vale para o país todo.
  to?: string
  variants?: string[]
  explanation: string
  meaning: Meaning
  alternatives?: Meaning[]
  context?: RegExp
}

// Exemplos editoriais. Uma expressão pode ter mais de um sentido, portanto
// a tradução pronta só vale para a frase inteira e a direção indicada.
const lessons: ReviewedExample[] = [
  {
    from: 'RS',
    to: 'SP',
    text: 'Pega o TRI',
    translation: 'Pega o Bilhete Único',
    explanation:
      'Aqui, “TRI” é o cartão usado no transporte público. Também dá para dizer “Pega o bilhete”.',
    meaning: { term: 'TRI', definition: 'Cartão de transporte.' },
    context: /\b(?:o|meu|teu|seu|do|no|cartão)\s+TRI\b/u,
  },
  {
    from: 'RS',
    text: 'Levei um xixi',
    variants: ['Levei xixi'],
    translation: 'Levei uma bronca.',
    explanation: 'A leitura aqui é figurada. Quem fala recebeu uma repreensão.',
    meaning: { term: 'Levar um xixi', definition: 'Levar uma bronca.' },
  },
]

function applies(q: Query, lesson: ReviewedExample) {
  return (
    (q.from === 'auto' || q.from === lesson.from || regions.get(q.from)?.uf === lesson.from) &&
    (!lesson.to || q.to === lesson.to || regions.get(q.to)?.uf === lesson.to)
  )
}

const forms = (lesson: ReviewedExample) => [lesson.text, ...(lesson.variants ?? [])]

export function reviewed(q: Query): Result | undefined {
  if (q.fromDetail || q.toDetail) return
  const available = lessons.filter((x) => applies(q, x))
  const exact = available.find((x) => forms(x).some((t) => phraseKey(q.text) === phraseKey(t)))
  const near = exact ? [] : available.filter((x) => forms(x).some((t) => likelyTypo(q.text, t)))
  const lesson = exact ?? (near.length === 1 ? near[0] : undefined)
  if (!lesson) return
  return {
    translation: lesson.translation,
    origin: q.from === 'auto' ? lesson.from : q.from,
    explanation: lesson.explanation,
    meanings: [lesson.meaning],
    alternatives: lesson.alternatives ?? [],
    source: exact ? 'dictionary' : 'suggestion',
    correction: exact ? undefined : lesson.text,
    uncertain: !exact,
  }
}

export function reference(q: Query) {
  return lessons.find(
    (x) =>
      applies(q, x) &&
      (x.context?.test(q.text) ||
        forms(x).some((t) => containsExpression(q.text, t) || phraseKey(q.text) === phraseKey(t))),
  )
}
