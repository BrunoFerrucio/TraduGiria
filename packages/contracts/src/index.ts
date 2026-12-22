import cities from './cities.json' with { type: 'json' }
export const clean = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
export const states = [
  ['AC', 'Acre', 'Acreano'],
  ['AL', 'Alagoas', 'Alagoano'],
  ['AP', 'Amapá', 'Amapaense'],
  ['AM', 'Amazonas', 'Amazonense'],
  ['BA', 'Bahia', 'Baiano'],
  ['CE', 'Ceará', 'Cearense'],
  ['DF', 'Distrito Federal', 'Brasiliense'],
  ['ES', 'Espírito Santo', 'Capixaba'],
  ['GO', 'Goiás', 'Goiano'],
  ['MA', 'Maranhão', 'Maranhense'],
  ['MT', 'Mato Grosso', 'Mato-grossense'],
  ['MS', 'Mato Grosso do Sul', 'Sul-mato-grossense'],
  ['MG', 'Minas Gerais', 'Mineiro'],
  ['PA', 'Pará', 'Paraense'],
  ['PB', 'Paraíba', 'Paraibano'],
  ['PR', 'Paraná', 'Paranaense'],
  ['PE', 'Pernambuco', 'Pernambucano'],
  ['PI', 'Piauí', 'Piauiense'],
  ['RJ', 'Rio de Janeiro', 'Fluminense'],
  ['RN', 'Rio Grande do Norte', 'Potiguar'],
  ['RS', 'Rio Grande do Sul', 'Gaúcho'],
  ['RO', 'Rondônia', 'Rondoniense'],
  ['RR', 'Roraima', 'Roraimense'],
  ['SC', 'Santa Catarina', 'Catarinense'],
  ['SP', 'São Paulo', 'Paulista'],
  ['SE', 'Sergipe', 'Sergipano'],
  ['TO', 'Tocantins', 'Tocantinense'],
]
export type Place = {
  id: string
  label: string
  uf: string
  detail: string
  kind: string
  search: string
}
const place = (
  id: string,
  label: string,
  uf: string,
  detail: string,
  kind: string,
  alias = '',
): Place => ({ id, label, uf, detail, kind, search: clean([label, detail, uf, alias].join(' ')) })
export const places = [
  ...states.map(([uf, name, label]) => place(uf, label, uf, name + ' · ' + uf, 'Estado')),
  ...[
    ['sp-interior', 'Interior paulista', 'Interior de São Paulo', 'Região'],
    ['sp-norte', 'Extremo Norte', 'São Paulo · SP', 'Zona', 'zona norte de sp'],
    ['sp-sul', 'Extremo Sul', 'São Paulo · SP', 'Zona', 'zona sul de sp'],
    ['sp-leste', 'Zona Leste', 'São Paulo · SP', 'Zona'],
    ['sp-oeste', 'Zona Oeste', 'São Paulo · SP', 'Zona'],
    ['sp-faria', 'Faria Lima', 'São Paulo · SP', 'Área'],
    ['sp-fin', 'Faria Lima', 'Mercado financeiro · SP', 'Grupo'],
    ['sp-mooca', 'Mooca', 'São Paulo · SP', 'Bairro'],
    ['sp-capao', 'Capão Redondo', 'São Paulo · SP', 'Bairro'],
  ].map(([id, label, detail, kind, a]) => place(id, label, 'SP', detail, kind, a)),
  ...cities.map(([id, label, uf]) =>
    place(
      String(id),
      String(label),
      String(uf),
      'Município · ' + uf,
      'Cidade',
      id === 3304557 ? 'carioca' : id === 3550308 ? 'paulistano capital' : '',
    ),
  ),
]
export const regions = new Map(places.map((p) => [p.id, p]))
export function name(id: string) {
  const p = regions.get(id)
  if (!p) return id === 'auto' ? 'Detectar origem' : 'Brasil'
  if (p.kind === 'Grupo') return 'Faria Lima · Mercado financeiro'
  if (p.kind === 'Cidade') return p.label + ' · ' + p.uf
  return p.label
}
export type Query = { text: string; from: string; to: string; fromDetail: string; toDetail: string }
export type Example = { text: string; translation: string }
export type Lesson = Query & Example & { useWithAI: boolean }
export type Meaning = { term: string; definition: string }
export type Answer = {
  translation: string
  origin: string
  explanation: string
  meanings: Meaning[]
  alternatives: Meaning[]
  uncertain: boolean
}
export type Result = Answer & {
  version?: string
  source: 'dictionary' | 'cache' | 'ai' | 'suggestion' | 'personal'
  correction?: string
  saved?: boolean
}
export type Entry = {
  term: string
  uf: string
  definition: string
  example: string
  variants: string[]
  source?: 'ai'
}
// Um verbete completo, como aparece no painel. UF “BR” vale para o Brasil todo.
export type Term = {
  uf: string
  term: string
  equivalent: string
  definition: string
  example: string
  variants: string[]
  other: string
  targets: Record<string, string>
}
export type Managed = Term & {
  id: string
  version: string
  mine: boolean
  edited: boolean
  hidden: boolean
}
export type Pending = {
  key: string
  term: string
  uf: string
  equivalent: string
  definition: string
  other: string
  contested: boolean
}
export type Verdict = 'certa' | 'duvidosa' | 'errada'
export type Check = {
  verdict: Verdict
  reason: string
  source: string
  better: string
  definition: string
}
export type Suggestion = {
  id: string
  entry: Term
  note: string
  // Gíria do dicionário que a sugestão corrige.
  fixes?: string
  origin: 'site' | 'pesquisa'
  sources: string[]
  count: number
  check?: Check
}
export const initial: Query = { text: '', from: 'auto', to: 'SP', fromDetail: '', toDetail: '' }
