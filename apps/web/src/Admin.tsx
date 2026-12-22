import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowUpRight,
  Check,
  Info,
  LoaderCircle,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  clean,
  name,
  states,
  type Managed,
  type Pending,
  type Suggestion,
  type Term,
} from '../../../packages/contracts/src/index.js'
import { apiBase } from './client'
import { Queue } from './Queue'
import './admin.css'

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public id?: string,
  ) {
    super(message)
  }
}
async function call<T>(route: string, token = '', method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(apiBase + '/api/admin/' + route, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(route.startsWith('suggestions/') ? 150000 : 60000),
  }).catch(() => {
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique a rede e tente de novo.')
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data)
    throw new ApiError(
      response.status,
      data?.error || 'O servidor não respondeu como esperado. Tente de novo.',
      data?.code,
      data?.id,
    )
  return data
}

// A sessão acaba ao fechar a aba.
const session = {
  read: () => {
    try {
      return sessionStorage.getItem('tg.admin') ?? ''
    } catch {
      return ''
    }
  },
  write: (token: string) => {
    try {
      if (token) sessionStorage.setItem('tg.admin', token)
      else sessionStorage.removeItem('tg.admin')
    } catch {
      // Sem armazenamento, a sessão vale até recarregar a página.
    }
  },
}

const blank: Term = {
  uf: 'RS',
  term: '',
  equivalent: '',
  definition: '',
  example: '',
  variants: [],
  other: '',
  targets: {},
}
type View = 'todas' | 'minhas' | 'sugestoes' | 'ia' | 'ocultas'
type Draft = { from?: Managed; start: Term; suggestion?: string }
type Data = { entries: Managed[]; pending: Pending[]; suggestions: Suggestion[]; ai: boolean }
const place = (uf: string) =>
  uf === 'BR' ? 'Brasil todo' : (states.find((s) => s[0] === uf)?.[1] ?? 'A definir')

export function Admin() {
  const [token, setToken] = useState(session.read)
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('todas')
  const [search, setSearch] = useState('')
  const [uf, setUf] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  const timer = useRef(0)

  useEffect(() => {
    document.title = 'Gerenciar gírias · TraduGíria'
  }, [])
  function info(message: string) {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3500)
  }
  function enter(value: string) {
    session.write(value)
    setToken(value)
  }
  async function request<T>(route: string, method?: string, body?: unknown) {
    try {
      return await call<T>(route, token, method, body)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) enter('')
      throw e
    }
  }
  async function load() {
    setError('')
    try {
      setData(await request('entries'))
    } catch (e) {
      if ((e as ApiError).status !== 401) setError((e as Error).message)
    }
  }
  useEffect(() => {
    if (token) void load()
  }, [token])

  const all = data?.entries ?? []
  const groups = useMemo(
    () => ({
      todas: all.filter((e) => !e.hidden),
      minhas: all.filter((e) => !e.hidden && (e.mine || e.edited)),
      ocultas: all.filter((e) => e.hidden),
    }),
    [data],
  )
  const match = (e: { uf: string; term: string; equivalent: string; variants?: string[] }) =>
    (!uf || e.uf === uf) &&
    clean([e.term, e.equivalent, ...(e.variants ?? [])].join(' ')).includes(clean(search))
  const rows = (view === 'ia' || view === 'sugestoes' ? [] : groups[view])
    .filter(match)
    .sort((a, b) => a.term.localeCompare(b.term, 'pt-BR'))
  const waiting = (data?.pending ?? []).filter(match)
  const suggested = (data?.suggestions ?? []).filter((x) => match(x.entry))

  async function act(key: string, work: () => Promise<unknown>, done: string) {
    setBusy(key)
    try {
      await work()
      info(done)
      await load()
    } catch (e) {
      const problem = e as ApiError
      info(problem.status === 401 ? 'Entre de novo e repita a ação.' : problem.message)
    } finally {
      setBusy('')
    }
  }
  const fromAI = (p: Pending): Term => ({
    ...blank,
    uf: p.uf || 'BR',
    term: p.term,
    equivalent: p.equivalent,
    definition: p.definition,
    other: p.other,
  })

  if (!token && !data) return <Login enter={enter} />
  const tabs: [View, string, number][] = [
    ['todas', 'Todas', groups.todas.length],
    ['minhas', 'Minhas', groups.minhas.length],
    ['sugestoes', 'Sugestões', data?.suggestions.length ?? 0],
    ['ia', 'Da IA', data?.pending.length ?? 0],
    ...(groups.ocultas.length || view === 'ocultas'
      ? ([['ocultas', 'Ocultas', groups.ocultas.length]] as [View, string, number][])
      : []),
  ]
  const shown = view === 'ia' ? waiting.length : rows.length
  const filtered = !!(search || uf)
  return (
    <>
      <header className="site">
        <div className="bar admin-bar">
          <a className="logo" href="/" aria-label="TraduGíria, abrir o site">
            <img src="/logo.svg" width="42" height="42" alt="" />
            Tradu<span>Gíria</span>
          </a>
          <div className="admin-exits">
            <a className="link" href="/">
              Ver o site <ArrowUpRight size={16} />
            </a>
            <button
              className="link"
              onClick={() => {
                enter('')
                setData(undefined)
              }}
            >
              <LogOut size={16} /> Sair
            </button>
          </div>
        </div>
      </header>
      <main className="admin">
        <div className="admin-title">
          <h1>Gírias</h1>
          <button
            className="primary"
            disabled={!data}
            onClick={() => setDraft({ start: { ...blank, uf: uf || 'RS' } })}
          >
            <Plus /> Adicionar gíria
          </button>
        </div>
        <div className="admin-tools">
          <div className="search">
            <Search />
            <input
              placeholder="Buscar gíria ou significado"
              aria-label="Buscar gíria ou significado"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Limpar busca">
                <X />
              </button>
            )}
          </div>
          <select
            aria-label="Filtrar por estado"
            value={uf}
            onChange={(e) => setUf(e.target.value)}
          >
            <option value="">Todos os estados</option>
            <Places />
          </select>
          <div className="admin-tabs" role="group" aria-label="Mostrar">
            {tabs.map(([id, label, count]) => (
              <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
                {label} <small>{data ? count : '–'}</small>
              </button>
            ))}
          </div>
        </div>
        {view === 'ia' && !!data?.pending.length && (
          <p className="admin-note">
            Respostas que a IA deu a palavras fora do dicionário. Aprovar publica para todos.
            Descartar faz o site dizer que não conhece a palavra.
          </p>
        )}
        {error ? (
          <div className="admin-empty problem">
            <Info />
            <div>
              {error}
              <br />
              <button className="link" onClick={load}>
                Tentar de novo
              </button>
            </div>
          </div>
        ) : !data ? (
          <div className="admin-empty" aria-busy="true">
            <LoaderCircle className="spin" /> Carregando as gírias…
          </div>
        ) : view === 'sugestoes' ? (
          <Queue
            rows={suggested}
            entries={data.entries}
            uf={uf}
            ai={data.ai}
            place={place}
            request={request}
            reload={load}
            info={info}
            open={(x) => {
              const now = data.entries.find((e) => e.id === x.fixes)
              const { definition, example } = x.entry
              setDraft({
                from: now,
                suggestion: x.id,
                start: {
                  ...(now ?? x.entry),
                  equivalent: x.check?.better || x.entry.equivalent,
                  definition: definition || x.check?.definition || (now?.definition ?? ''),
                  example: example || (now?.example ?? ''),
                },
              })
            }}
          />
        ) : !shown ? (
          <div className="admin-empty">
            {filtered ? (
              <>
                <p>Nenhuma gíria encontrada{search && ` para “${search}”`}.</p>
                {search && view !== 'ocultas' ? (
                  <button
                    className="link"
                    onClick={() => setDraft({ start: { ...blank, uf: uf || 'RS', term: search } })}
                  >
                    <Plus size={16} /> Adicionar “{search}”
                  </button>
                ) : (
                  <button
                    className="link"
                    onClick={() => {
                      setSearch('')
                      setUf('')
                    }}
                  >
                    Limpar filtros
                  </button>
                )}
              </>
            ) : view === 'ia' ? (
              <p>Nada para revisar. As próximas respostas da IA aparecem aqui.</p>
            ) : view === 'ocultas' ? (
              <p>Nenhuma gíria oculta.</p>
            ) : (
              <>
                <p>Você ainda não adicionou nem alterou gírias.</p>
                <button className="link" onClick={() => setDraft({ start: blank })}>
                  <Plus size={16} /> Adicionar a primeira
                </button>
              </>
            )}
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Gíria</th>
                <th scope="col">Significa</th>
                <th scope="col">Estado</th>
                {view !== 'ia' && <th scope="col">Origem</th>}
                <th scope="col">
                  <span className="hidden-label">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {view === 'ia'
                ? waiting.map((p) => (
                    <tr key={p.key}>
                      <th scope="row">{p.term}</th>
                      <td className="means">
                        {p.equivalent}
                        <small>{p.definition}</small>
                        {p.contested && <small className="warn">Contestada por votos</small>}
                      </td>
                      <td className="where">{place(p.uf)}</td>
                      <td className="acts">
                        <button
                          className="link"
                          disabled={!!busy}
                          onClick={() =>
                            // Sem estado definido, a ficha abre para você escolher.
                            p.uf
                              ? act(
                                  p.key,
                                  () => request('entries', 'POST', fromAI(p)),
                                  `“${p.term}” aprovada. Já vale para todos.`,
                                )
                              : setDraft({ start: fromAI(p) })
                          }
                        >
                          {busy === p.key ? (
                            <LoaderCircle className="spin" size={16} />
                          ) : (
                            <Check size={16} />
                          )}
                          Aprovar
                        </button>
                        <button
                          className="icon"
                          aria-label={'Corrigir ' + p.term}
                          title="Corrigir"
                          disabled={!!busy}
                          onClick={() => setDraft({ start: fromAI(p) })}
                        >
                          <Pencil />
                        </button>
                        <button
                          className="icon"
                          aria-label={'Descartar ' + p.term}
                          title="Descartar"
                          disabled={!!busy}
                          onClick={() =>
                            act(
                              p.key,
                              () => request('pending/discard', 'POST', { key: p.key }),
                              `Resposta para “${p.term}” descartada.`,
                            )
                          }
                        >
                          <X />
                        </button>
                      </td>
                    </tr>
                  ))
                : rows.map((e) => (
                    <tr key={e.id}>
                      <th scope="row">{e.term}</th>
                      <td className="means">{e.equivalent}</td>
                      <td className="where">
                        {place(e.uf)}
                        {(e.mine || e.edited) && (
                          <span className="origin"> · {e.mine ? 'Minha' : 'Alterada por mim'}</span>
                        )}
                      </td>
                      <td className="source-cell">
                        {e.mine ? 'Minha' : e.edited ? 'Alterada por mim' : 'Do projeto'}
                      </td>
                      <td className="acts">
                        {e.hidden ? (
                          <button
                            className="link"
                            disabled={!!busy}
                            onClick={() =>
                              act(
                                e.id,
                                () =>
                                  request(
                                    `entries/${encodeURIComponent(e.id)}/restore`,
                                    'POST',
                                    {},
                                  ),
                                `“${e.term}” voltou ao dicionário.`,
                              )
                            }
                          >
                            {busy === e.id ? (
                              <LoaderCircle className="spin" size={16} />
                            ) : (
                              <RotateCcw size={16} />
                            )}
                            Restaurar
                          </button>
                        ) : (
                          <button
                            className="icon"
                            aria-label={'Editar ' + e.term}
                            title="Editar"
                            onClick={() => setDraft({ from: e, start: e })}
                          >
                            <Pencil />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        )}
      </main>
      {draft && data && (
        <Form
          key={
            (draft.suggestion ?? '') +
            (draft.from?.id ?? 'nova') +
            (draft.from?.version ?? draft.start.term)
          }
          draft={draft}
          request={request}
          reload={load}
          entries={data.entries}
          open={(entry) => setDraft({ from: entry, start: entry })}
          close={(message) => {
            setDraft(undefined)
            if (message) {
              info(message)
              void load()
            }
          }}
        />
      )}
      {!token && <Login enter={enter} again />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}

const Places = () => (
  <>
    <option value="BR">Brasil todo</option>
    {states.map(([id, label]) => (
      <option key={id} value={id}>
        {label}
      </option>
    ))}
  </>
)

function Login({ enter, again = false }: { enter: (token: string) => void; again?: boolean }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(true)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (again) dialog.current?.showModal()
    call<{ configured: boolean }>('session')
      .then((s) => setReady(s.configured))
      .catch(() => {})
  }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      enter((await call<{ token: string }>('session', '', 'POST', { password })).token)
    } catch (problem) {
      setError((problem as Error).message)
      setBusy(false)
    }
  }
  const form = (
    <form className="admin-login" onSubmit={submit}>
      <img src="/logo.svg" width="48" height="48" alt="" />
      <h1>{again ? 'Entre de novo' : 'Gerenciar gírias'}</h1>
      {!ready ? (
        <p>
          O painel ainda não tem senha. No arquivo <code>.env</code> do servidor, preencha{' '}
          <code>ADMIN_PASSWORD</code> com 12 caracteres ou mais e reinicie a API.
        </p>
      ) : (
        <>
          <p>
            {again
              ? 'A sessão terminou. O que você estava digitando continua aqui.'
              : 'Só para quem cuida do dicionário.'}
          </p>
          <label>
            Senha
            <input
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy && <LoaderCircle className="spin" />} Entrar
          </button>
        </>
      )}
      {!again && (
        <a className="link" href="/">
          Voltar ao tradutor
        </a>
      )}
    </form>
  )
  return again ? (
    <dialog
      className="teach"
      ref={dialog}
      aria-label="Entrar de novo"
      onCancel={(e) => e.preventDefault()}
    >
      {form}
    </dialog>
  ) : (
    <main className="admin-door">{form}</main>
  )
}

type FormProps = {
  draft: Draft
  entries: Managed[]
  request: <T>(route: string, method?: string, body?: unknown) => Promise<T>
  reload: () => Promise<void>
  open: (entry: Managed) => void
  close: (message?: string) => void
}
function Form({ draft, entries, request, reload, open, close }: FormProps) {
  const { from, start } = draft
  const dialog = useRef<HTMLDialogElement>(null)
  const [entry, setEntry] = useState<Term>(() => ({
    uf: start.uf,
    term: start.term,
    equivalent: start.equivalent,
    definition: start.definition,
    example: start.example,
    variants: start.variants,
    other: start.other,
    targets: start.targets,
  }))
  const [variants, setVariants] = useState(start.variants.join(', '))
  const [targets, setTargets] = useState(Object.entries(start.targets))
  const [problem, setProblem] = useState<ApiError>()
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const first = useRef('')
  const complete: Term = {
    ...entry,
    variants: [
      ...new Set(
        variants
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ],
    targets: Object.fromEntries(targets.filter(([id, text]) => id && text.trim())),
  }
  const snapshot = JSON.stringify(complete)
  useEffect(() => {
    first.current = snapshot
    dialog.current!.showModal()
  }, [])
  const set = (part: Partial<Term>) => setEntry({ ...entry, ...part })
  function leave() {
    if (snapshot === first.current || confirm('Descartar o que você digitou?')) close()
  }
  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true)
    setProblem(undefined)
    try {
      await work()
      close(message)
    } catch (e) {
      setProblem(e as ApiError)
      setRemoving(false)
      setBusy(false)
    }
  }
  const path = from && 'entries/' + encodeURIComponent(from.id)
  // Salvar também tira a sugestão da fila.
  const origin = draft.suggestion ? '?suggestion=' + draft.suggestion : ''
  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(
      () =>
        path
          ? request(path + origin, 'PUT', { ...complete, version: from.version })
          : request('entries' + origin, 'POST', complete),
      `“${complete.term}” salva. Já vale para todos.`,
    )
  }
  async function newest() {
    setBusy(true)
    try {
      const { entries } = await request<{ entries: Managed[] }>('entries')
      const latest = entries.find((x) => x.id === from!.id && !x.hidden)
      await reload()
      if (latest) open(latest)
      else close('Esta gíria não está mais no dicionário.')
    } catch (e) {
      setProblem(e as ApiError)
      setBusy(false)
    }
  }
  const duplicate = problem?.code === 'duplicate' && entries.find((x) => x.id === problem.id)
  return (
    <dialog
      className="teach admin-form"
      ref={dialog}
      aria-labelledby="form-title"
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
    >
      <div className="heading">
        <h2 id="form-title">{from ? 'Editar gíria' : 'Adicionar gíria'}</h2>
        <button className="icon" type="button" onClick={leave} aria-label="Fechar">
          <X />
        </button>
      </div>
      <form onSubmit={save}>
        <div className="pair">
          <label>
            Gíria
            <input
              autoFocus={!start.term}
              required
              maxLength={80}
              placeholder="Ex.: Pechada"
              value={entry.term}
              onChange={(e) => set({ term: e.target.value })}
            />
          </label>
          <label>
            Estado
            <select value={entry.uf} onChange={(e) => set({ uf: e.target.value })}>
              <Places />
            </select>
          </label>
        </div>
        <label>
          Significado
          <input
            required
            maxLength={120}
            placeholder="Ex.: Batida"
            value={entry.equivalent}
            onChange={(e) => set({ equivalent: e.target.value })}
          />
          <small>Em palavras que qualquer brasileiro entende. É o que aparece em destaque.</small>
        </label>
        <label>
          Explicação
          <textarea
            required
            rows={2}
            maxLength={300}
            placeholder="Ex.: Colisão, em geral entre carros."
            value={entry.definition}
            onChange={(e) => set({ definition: e.target.value })}
          />
        </label>
        <label>
          <span>
            Exemplo <i>opcional</i>
          </span>
          <input
            maxLength={200}
            placeholder="Ex.: Deu uma pechada feia na esquina."
            value={entry.example}
            onChange={(e) => set({ example: e.target.value })}
          />
        </label>
        <details open={!!(start.variants.length || start.other || targets.length)}>
          <summary>Mais detalhes</summary>
          <label>
            <span>
              Outras grafias <i>opcional</i>
            </span>
            <input
              maxLength={600}
              placeholder="Ex.: peixada, pexada"
              value={variants}
              onChange={(e) => setVariants(e.target.value)}
            />
            <small>Separe por vírgula. Todas levam a esta gíria.</small>
          </label>
          <label>
            <span>
              Outro sentido <i>opcional</i>
            </span>
            <input
              maxLength={200}
              placeholder="Ex.: Também é o prato feito com peixe."
              value={entry.other}
              onChange={(e) => set({ other: e.target.value })}
            />
          </label>
          <fieldset>
            <legend>
              Como se diz em outro estado <i>opcional</i>
            </legend>
            {targets.map(([id, text], i) => {
              const change = (next: [string, string]) =>
                setTargets(targets.map((t, at) => (at === i ? next : t)))
              return (
                <div className="target" key={i}>
                  <select
                    aria-label={`Estado ${i + 1}`}
                    value={id}
                    onChange={(e) => change([e.target.value, text])}
                  >
                    {states.map(([value, label]) => (
                      <option
                        key={value}
                        value={value}
                        disabled={value !== id && targets.some((t) => t[0] === value)}
                      >
                        {label}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={'Como se diz em ' + place(id)}
                    maxLength={80}
                    value={text}
                    onChange={(e) => change([id, e.target.value])}
                  />
                  <button
                    type="button"
                    className="icon"
                    aria-label={'Remover ' + place(id)}
                    onClick={() => setTargets(targets.filter((_, at) => at !== i))}
                  >
                    <X />
                  </button>
                </div>
              )
            })}
            <button
              type="button"
              className="link"
              onClick={() => {
                const free = ['SP', 'RJ', 'MG', 'BA', ...states.map((s) => s[0])].find(
                  (id) => id !== entry.uf && !targets.some((t) => t[0] === id),
                )
                if (free) setTargets([...targets, [free, '']])
              }}
            >
              <Plus size={16} /> Adicionar estado
            </button>
          </fieldset>
        </details>
        {problem && (
          <p role="alert">
            {problem.status === 401 ? 'Entre de novo e salve outra vez.' : problem.message}{' '}
            {duplicate && (
              <button type="button" className="link" onClick={() => open(duplicate)}>
                Abrir a existente
              </button>
            )}
            {problem.code === 'stale' && (
              <button type="button" className="link" onClick={newest}>
                Carregar a versão nova
              </button>
            )}
          </p>
        )}
        {removing ? (
          <div className="actions" role="group" aria-label="Confirmar exclusão">
            <span className="grow">
              {from!.mine
                ? `Excluir “${from!.term}” de vez?`
                : `Tirar “${from!.term}” do site? Dá para restaurar depois.`}
            </span>
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => setRemoving(false)}
            >
              Manter
            </button>
            <button
              type="button"
              className="danger"
              autoFocus
              disabled={busy}
              onClick={() =>
                run(
                  () => request(`${path}?version=${encodeURIComponent(from!.version)}`, 'DELETE'),
                  `“${from!.term}” saiu do dicionário.`,
                )
              }
            >
              Excluir
            </button>
          </div>
        ) : (
          <div className="actions">
            {from && (
              <button
                type="button"
                className="link remove"
                disabled={busy}
                onClick={() => setRemoving(true)}
              >
                <Trash2 size={16} /> Excluir
              </button>
            )}
            {from?.edited && (
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() =>
                  confirm('Desfazer suas alterações e voltar ao texto original?') &&
                  run(
                    () => request(path + '/restore', 'POST', {}),
                    `“${from.term}” voltou ao original.`,
                  )
                }
              >
                <RotateCcw size={16} /> Restaurar original
              </button>
            )}
            <button className="primary" disabled={busy}>
              {busy ? <LoaderCircle className="spin" /> : <Check />} Salvar
            </button>
          </div>
        )}
      </form>
    </dialog>
  )
}
