import {
  clean,
  regions,
  type Query,
  type Answer,
  type Entry,
  type Term,
} from '../../../packages/contracts/src/index.js'
import {
  containsExpression,
  likelyTypo,
  phraseKey,
} from '../../../packages/contracts/src/memory.js'
import { reference } from './lessons.js'
import { rows } from './terms.js'
type Seed = Entry & { targets: Record<string, string>; equivalent: string; other?: string }
function term(
  uf: string,
  term: string,
  equivalent: string,
  definition: string,
  example: string,
  targets: Record<string, string> = {},
  variants: string[] = [],
): Seed {
  return { term, uf, equivalent, definition, example, targets, variants }
}
const cool = { SP: 'Da hora', RJ: 'Maneiro', BA: 'Massa', RS: 'Tri', MG: 'Bacana' }
const base = [
  term(
    'RS',
    'Afude',
    'Muito legal',
    'Algo muito bom ou empolgante. É uma expressão bem informal.',
    'O show de ontem foi afude!',
    { ...cool, SP: 'Muito legal' },
    ['a fude'],
  ),
  term(
    'RS',
    'Bah',
    'Nossa',
    'Expressa surpresa, admiração ou até desapontamento, conforme o tom.',
    'Bah, que vista linda!',
    { SP: 'Nossa', MG: 'Uai' },
  ),
  term(
    'RS',
    'Tri',
    'Muito legal',
    'Pode indicar algo muito bom ou intensificar um adjetivo, como em “tri bonito”.',
    'Bah, que lugar tri!',
    cool,
  ),
  term(
    'RS',
    'Guri',
    'Menino',
    'Jeito informal de chamar um menino ou rapaz.',
    'Esse guri joga bem!',
    { SP: 'Moleque', RJ: 'Garoto', CE: 'Menino' },
    ['gurizinho'],
  ),
  term(
    'RS',
    'Guria',
    'Menina',
    'Jeito informal de se referir a uma menina ou moça.',
    'A guria chegou cedo.',
    { SP: 'Menina', RJ: 'Garota' },
  ),
  term(
    'RS',
    'Tchê',
    'Amigo',
    'Chamamento que dá ênfase ou chama a atenção de alguém.',
    'Mas olha só, tchê!',
    { SP: 'Meu', RJ: 'Cara' },
  ),
  term(
    'RS',
    'Capaz',
    'Imagina',
    'Pode recusar um agradecimento ou expressar incredulidade.',
    'Capaz, não foi nada!',
    { SP: 'Imagina' },
  ),
  term(
    'RS',
    'Lagartear',
    'Tomar sol',
    'Ficar ao sol, geralmente para se aquecer ou descansar.',
    'Vamos lagartear depois do almoço?',
    { SP: 'Ficar de boa no sol' },
  ),
  term(
    'RS',
    'Baita',
    'Enorme',
    'Dá ênfase ao tamanho ou à qualidade de alguma coisa.',
    'Foi um baita passeio!',
    { SP: 'Belo' },
  ),
  term(
    'RS',
    'Barbaridade',
    'Nossa',
    'Interjeição de surpresa ou espanto.',
    'Barbaridade, que frio!',
    { SP: 'Caramba' },
  ),
  term(
    'SP',
    'Da hora',
    'Muito legal',
    'Algo divertido, interessante ou de que se gostou muito.',
    'Que ideia da hora!',
    cool,
    ['dahora', 'daora', 'da hora demais'],
  ),
  term(
    'SP',
    'Mano',
    'Amigo',
    'Forma de chamar alguém com familiaridade.',
    'E aí, mano, tudo certo?',
    { RS: 'Tchê', RJ: 'Cara', BA: 'Meu rei' },
  ),
  term(
    'SP',
    'Rolê',
    'Passeio',
    'Saída com amigos ou volta sem destino certo.',
    'Bora dar um rolê?',
    { RS: 'Banda', RJ: 'Volta' },
    ['rolezinho'],
  ),
  term(
    'SP',
    'Meu',
    'Amigo',
    'Chamamento informal, especialmente no início de uma conversa.',
    'Meu, que trânsito!',
    { RS: 'Tchê', RJ: 'Cara' },
  ),
  term(
    'SP',
    'Mó',
    'Muito',
    'Intensifica a palavra seguinte, como em “mó legal”.',
    'Foi mó legal!',
    { RS: 'Tri' },
  ),
  term(
    'SP',
    'Trampo',
    'Trabalho',
    'Forma informal de falar de emprego ou serviço.',
    'Saí do trampo agora.',
    { RS: 'Serviço' },
  ),
  term(
    'SP',
    'Deu ruim',
    'Deu errado',
    'Indica que algo não saiu como o esperado.',
    'Fui pegar o ônibus e deu ruim.',
  ),
  term(
    'SP',
    'Muito legal',
    'Muito bom',
    'Elogio para algo de que se gostou bastante.',
    'Esse show foi muito legal!',
    { ...cool, RS: 'Afude' },
  ),
  term(
    'SP',
    'Moleque',
    'Menino',
    'Pode ser um jeito informal de dizer menino. O tom também pode ser ofensivo.',
    'Esse moleque joga bem!',
    { RS: 'Guri' },
  ),
  term(
    'RJ',
    'Maneiro',
    'Muito legal',
    'Algo que chama a atenção de um jeito positivo.',
    'Que lugar maneiro!',
    cool,
  ),
  term(
    'RJ',
    'Coé',
    'E aí?',
    'Cumprimento descontraído ou pergunta sobre o que está acontecendo.',
    'Coé, tudo bem?',
    { SP: 'E aí?' },
    ['qual é'],
  ),
  term(
    'RJ',
    'Bolado',
    'Chateado',
    'Pode indicar incômodo ou surpresa, conforme o contexto.',
    'Fiquei bolado com isso.',
  ),
  term(
    'MG',
    'Trem',
    'Coisa',
    'Palavra usada para se referir a objetos, situações ou ideias.',
    'Que trem bom!',
    { SP: 'Negócio', RJ: 'Parada' },
  ),
  term(
    'MG',
    'Uai',
    'Ué',
    'Interjeição que pode expressar dúvida, espanto ou ênfase.',
    'Uai, você já voltou?',
    { SP: 'Ué', RS: 'Bah' },
  ),
  term('MG', 'Sô', 'Meu amigo', 'Chamamento informal para reforçar uma fala.', 'Espera aí, sô!', {
    RS: 'Tchê',
    SP: 'Meu',
  }),
  term(
    'BA',
    'Massa',
    'Muito legal',
    'Elogio a algo agradável ou interessante. Também se ouve em outras regiões.',
    'A festa foi massa!',
    cool,
  ),
  term(
    'BA',
    'Barril',
    'Complicado',
    'Pode descrever uma situação difícil ou algo impressionante.',
    'Essa prova foi barril!',
  ),
  term(
    'BA',
    'Oxe',
    'Ué',
    'Interjeição comum em várias partes do Nordeste para demonstrar surpresa.',
    'Oxe, já acabou?',
    { RS: 'Bah', SP: 'Ué' },
    ['oxente'],
  ),
  term(
    'PE',
    'Arretado',
    'Muito bom',
    'Pode elogiar algo ou indicar que alguém está bravo.',
    'Que som arretado!',
    cool,
  ),
  term(
    'CE',
    'Abestado',
    'Bobo',
    'Pode ser uma brincadeira entre amigos ou uma ofensa, dependendo do tom.',
    'Deixa de ser abestado!',
  ),
  term(
    'PA',
    'Égua',
    'Nossa',
    'Interjeição de surpresa ou admiração, conforme a entonação.',
    'Égua, que chuva!',
    { RS: 'Bah', SP: 'Caramba' },
  ),
  term(
    'PR',
    'Piá',
    'Menino',
    'Jeito informal de se referir a um garoto.',
    'Quando eu era piá, jogava bola.',
    { RS: 'Guri', SP: 'Moleque' },
  ),
  term(
    'SC',
    'Manezinho',
    'Nativo de Florianópolis',
    'Pode indicar alguém ligado à cultura local da ilha.',
    'Ele é manezinho da ilha.',
  ),
  term(
    'DF',
    'Véi',
    'Cara',
    'Forma informal de chamar alguém, também usada em outros estados.',
    'Véi, olha isso!',
    { SP: 'Mano', RS: 'Tchê' },
    ['véio'],
  ),
  term(
    'GO',
    'Dar conta',
    'Conseguir',
    'Ter condições de fazer algo.',
    'Você dá conta de chegar cedo?',
  ),
]
const others: Record<string, string> = {
  Massa: 'Pode se referir a uma mistura de ingredientes, como massa de pão.',
  Trem: 'Também pode significar o veículo que anda sobre trilhos.',
  Capaz: 'Como pergunta, pode significar “Sério?”.',
  Tri: 'Antes de um adjetivo, pode significar “muito”.',
  Meu: 'Também pode indicar posse.',
  Égua: 'Em sentido literal, é a fêmea do cavalo.',
  Arretado: 'Pode indicar que uma pessoa está brava.',
}
for (const s of base) s.other = others[s.term]
const project: Seed[] = [
  ...base,
  ...rows.map(([uf, name, equivalent, definition, example, variants, other]) => ({
    ...term(uf, name, equivalent, definition, example, {}, variants),
    other,
  })),
]
export const normalized = phraseKey
type Entries = (Term & { mine?: boolean })[]
export const forms = (s: { term: string; variants: string[] }) => [s.term, ...s.variants]
// Verbetes que vêm com o projeto. O painel guarda no banco só o que muda em relação a eles.
export const seeds: (Term & { id: string })[] = project.map((s) => ({
  ...s,
  other: s.other ?? '',
  id: s.uf + ':' + normalized(s.term),
}))

// O dicionário em uso fica em memória. Uma mesma palavra pode ter um verbete por estado.
let entries: Entries = []
let index = new Map<string, Entries>()
export function use(list: Entries) {
  entries = list
  index = new Map()
  for (const s of list)
    for (const form of forms(s)) {
      const key = normalized(form)
      const same = index.get(key) ?? []
      // Um verbete do painel vem antes dos que já existiam.
      index.set(key, s.mine ? [s, ...same] : [...same, s])
    }
}
export const current = () => entries
use(seeds)

// “O que significa peixada?” é uma busca por “peixada”.
const question =
  /^(?:(?:o )?que (?:e|significa|quer dizer)|(?:qual )?(?:e )?o significado d[aeo]|significado d[aeo]|giria) (?:(?:um|uma|a|o|giria|palavra|expressao) )*/
const subject = (text: string) => normalized(normalized(text).replace(question, ''))

function find(q: Query) {
  const key = subject(q.text)
  const options = index.get(key)
  if (!options) return
  const uf = regions.get(q.from)?.uf
  if (!uf) return options[0]
  // Prefere o sentido do estado escolhido e, depois, a grafia exata.
  return (
    options.find((s) => s.uf === uf) ??
    options.find((s) => normalized(s.term) === key) ??
    options[0]
  )
}
export function entry(s: Term): Entry {
  const { term, uf, definition, example, variants } = s
  return { term, uf, definition, example, variants }
}
function explain(s: Term, to: string): Answer {
  const uf = regions.get(to)!.uf
  return {
    translation: (uf !== s.uf && s.targets[uf]) || s.equivalent,
    origin: s.uf === 'BR' ? 'auto' : s.uf,
    explanation: s.definition,
    meanings: [{ term: s.term, definition: s.equivalent }],
    alternatives: s.other ? [{ term: 'Outro sentido', definition: s.other }] : [],
    uncertain: false,
  }
}

// Letras trocadas que não mudam o som: “xis/chis”, “cusco/cusko”, “cacetinho/cassetinho”.
const sound = (text: string) =>
  text
    .replace(/ch/g, 'x')
    .replace(/ei(?=[xj])/g, 'e')
    .replace(/ou/g, 'o')
    .replace(/qu(?=[ei])/g, 'k')
    .replace(/c(?=[ei])/g, 's')
    .replace(/[cq]/g, 'k')
    .replace(/z/g, 's')
    .replace(/y/g, 'i')
    .replace(/\bh/g, '')
    .replace(/([a-z])\1+/g, '$1')

export function suggestion(q: Query): (Answer & { correction: string }) | undefined {
  const text = subject(q.text)
  if (index.has(text) || Object.hasOwn(phrases, text)) return
  const close = (test: (form: string) => boolean) => {
    const found = entries.filter((s) => forms(s).some((form) => test(normalized(form))))
    return found.length === 1 ? found[0] : undefined
  }
  const match =
    (text.length >= 4 && close((form) => sound(form) === sound(text))) ||
    close((form) => likelyTypo(text, form)) ||
    (text === 'largatear' && index.get('lagartear')?.[0])
  if (match) return { ...explain(match, q.to), uncertain: true, correction: match.term }
}
const phrases: Record<string, [string, string, string]> = {
  'bah, que lugar tri': ['RS', 'SP', 'Nossa, que lugar da hora!'],
  'bah, esse guri e muito tri': ['RS', 'SP', 'Nossa, esse moleque é muito da hora!'],
  'bah, que baita role, tche': ['RS', 'SP', 'Nossa, que rolê da hora, meu!'],
  'o show de ontem foi afude': ['RS', 'SP', 'O show de ontem foi muito legal!'],
  'esse lugar e afude': ['RS', 'SP', 'Esse lugar é muito legal!'],
  'a festa foi massa': ['BA', 'SP', 'A festa foi da hora!'],
  'que trem bom': ['MG', 'SP', 'Que negócio bom!'],
  'nossa, que lugar da hora': ['SP', 'RS', 'Bah, que lugar tri!'],
}
// O que foi criado ou alterado no painel vale mais do que qualquer exemplo do projeto.
export function managed(q: Query): Answer | undefined {
  const seed = find(q)
  return seed?.mine ? explain(seed, q.to) : undefined
}

// Consulta gratuita: gíria, frase pronta ou o caminho inverso (do português comum para a gíria).
export function lookup(q: Query): Answer | undefined {
  const seed = find(q)
  if (seed) return explain(seed, q.to)
  if (q.fromDetail || q.toDetail) return
  const key = normalized(q.text)
  const from = regions.get(q.from)?.uf
  const to = regions.get(q.to)!.uf
  const phrase = Object.hasOwn(phrases, key) ? phrases[key] : undefined
  if (phrase && (!from || from === phrase[0]) && to === phrase[1]) {
    const parts = entries.filter((s) => s.uf === phrase[0] && containsExpression(q.text, s.term))
    return {
      translation: phrase[2],
      origin: phrase[0],
      explanation: parts.map((s) => s.definition).join(' '),
      meanings: parts.map((s) => ({ term: s.term, definition: s.equivalent })),
      alternatives: [],
      uncertain: false,
    }
  }
  if (from === to) return
  const local = entries.find((s) => s.uf === to && normalized(s.equivalent) === key)
  if (local)
    return {
      translation: local.term,
      origin: q.from,
      explanation: local.definition,
      meanings: [{ term: local.term, definition: local.equivalent }],
      alternatives: [],
      uncertain: false,
    }
}

// Gírias conhecidas dentro de uma frase. Servem de referência para a IA.
// Em palavras curtas o acento decide: “nó” e “sô” são gírias, “no” e “só” não.
export function known(text: string) {
  const words: string[] =
    text
      .normalize('NFC')
      .toLowerCase()
      .match(/\p{L}+/gu) ?? []
  return entries.filter((s) =>
    forms(s).some((form) =>
      form.length <= 3 && clean(form) !== form.toLowerCase()
        ? words.length > 1 && words.includes(form.toLowerCase())
        : containsExpression(text, form),
    ),
  )
}

// Quando o provedor está indisponível, explicar só os trechos reconhecidos.
// Uma explicação parcial não vira uma tradução confirmada no cache.
export function partial(q: Query): Answer | undefined {
  const ref = reference(q)
  if (ref)
    return {
      origin: q.from === 'auto' ? ref.from : q.from,
      translation: ref.meaning.term + ' → ' + ref.meaning.definition,
      explanation:
        'Este é um sentido possível para o trecho. A frase completa depende do contexto.',
      meanings: [],
      alternatives: [],
      uncertain: true,
    }
  // Palavras que também são comuns no sentido literal ficam de fora.
  const literal: string[] = ['Meu', 'Trem', 'Massa', 'Égua', 'Capaz', 'Muito legal']
  const matches = known(q.text)
    .filter((s) => !literal.includes(s.term) && (!s.other || ['Tri', 'Arretado'].includes(s.term)))
    .slice(0, 5)
  if (!matches.length) return
  const origin = new Set(matches.map((x) => x.uf))
  const dest = regions.get(q.to)!
  return {
    origin: q.from === 'auto' && origin.size === 1 ? matches[0].uf : q.from,
    translation: matches
      .map((s) => s.term + ' → ' + ((s.uf !== dest.uf && s.targets[dest.uf]) || s.equivalent))
      .join('\n'),
    explanation:
      'Reconheci estas expressões no dicionário. A adaptação da frase completa precisa da IA.',
    meanings: matches.map((s) => ({ term: s.term, definition: s.definition })),
    alternatives: [],
    uncertain: true,
  }
}
