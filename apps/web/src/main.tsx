import { Legal } from './Legal'
import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useState, useRef, useEffect, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  Languages,
  BookOpen,
  History,
  Bookmark,
  BookmarkCheck,
  Volume2,
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  X,
  Trash2,
  Search,
  Lightbulb,
  MessageSquarePlus,
  ArrowLeft,
  Sparkles,
  LoaderCircle,
  Info,
  Shuffle,
  Globe2,
  GraduationCap,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/plus-jakarta-sans'
import './style.css'
import {
  initial,
  clean,
  name,
  regions,
  type Entry,
  type Result,
  type Query,
  type Lesson,
} from '../../../packages/contracts/src/index.js'
import { recall, sameLesson } from '../../../packages/contracts/src/memory.js'
import { api, read, write, prepend, keyOf, type Item } from './client'
import { Region } from './Region'
import { Teach } from './Teach'
import { Suggest, type Draft } from './Suggest'
import { pick } from './featured'

// O painel só é baixado por quem abre /admin.
const Admin = lazy(() => import('./Admin').then((m) => ({ default: m.Admin })))
const examples = ['Afude', 'Pechada', 'Uai', 'Bah, que lugar tri!']
type Page = 'Tradutor' | 'Dicionário' | 'Histórico' | 'Favoritos'
const tabs = [
  ['Tradutor', Languages],
  ['Dicionário', BookOpen],
  ['Histórico', History],
  ['Favoritos', Bookmark],
] as const
function Icon({
  label,
  children,
  click,
  active = false,
  disabled = false,
}: {
  label: string
  children: ReactNode
  click: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={'icon ' + (active ? 'selected' : '')}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={click}
    >
      {children}
    </button>
  )
}
function App() {
  const [page, setPage] = useState<Page>('Tradutor')
  const [highlight] = useState(pick)
  const [q, setQ] = useState<Query>(initial),
    [result, setResult] = useState<Result>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [dict, setDict] = useState<Entry[]>([]),
    [failed, setFailed] = useState(false)
  const [history, setHistory] = useState(() => read<Item[]>('history', [])),
    [favs, setFavs] = useState(() => read<Item[]>('favs', []))
  const [lessons, setLessons] = useState(() => read<Lesson[]>('lessons', []))
  const [teaching, setTeaching] = useState(false)
  const [suggesting, setSuggesting] = useState<Draft>()
  const [keep, setKeep] = useState(() => read('keep', true)),
    [search, setSearch] = useState('')
  const [toast, notify] = useState(''),
    [copied, setCopied] = useState(false),
    [voted, setVoted] = useState<boolean>(),
    [voting, setVoting] = useState(false)
  const controller = useRef<AbortController | null>(null),
    input = useRef<HTMLTextAreaElement>(null),
    timer = useRef(0)
  const favorite = favs.some((i) => keyOf(i.q) === keyOf(q))
  function info(message: string) {
    notify(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      notify('')
      setCopied(false)
    }, 2700)
  }
  function loadDict() {
    setFailed(false)
    api<Entry[]>('dictionary')
      .then(setDict)
      .catch(() => setFailed(true))
  }
  useEffect(loadDict, [])
  function update(query: Query) {
    controller.current?.abort()
    setBusy(false)
    setQ(query)
    setResult(undefined)
    setError('')
    setVoted(undefined)
    setCopied(false)
  }
  function navigate(p: Page) {
    setPage(p)
    setSearch('')
    window.scrollTo(0, 0)
    if (p === 'Dicionário') loadDict()
  }
  function record(key: 'history' | 'favs', items: Item[]) {
    if (!write(key, items)) info('Sem espaço local. Alterações valem apenas nesta sessão.')
    if (key === 'history') setHistory(items)
    else setFavs(items)
  }
  function changeLessons(next: Lesson[], saved?: Lesson) {
    setLessons(next)
    if (!saved) {
      if (result?.source === 'personal') {
        update(q)
        setResult(recall(q, next).result)
      }
      return
    }
    const { translation, useWithAI, ...query } = saved
    const learned = recall(query, next).result!
    setTeaching(false)
    update(query)
    setResult(learned)
    const corrected = { q: query, result: learned }
    if (keep)
      record(
        'history',
        prepend(
          history.filter((x) => !sameLesson(x.q, query)),
          corrected,
        ),
      )
    if (favs.some((x) => sameLesson(x.q, query)))
      record(
        'favs',
        favs.map((x) => (sameLesson(x.q, query) ? { ...x, result: learned } : x)),
      )
    info('Tradução salva neste navegador')
  }
  async function translate(query = q) {
    const request = { ...query, text: query.text.trim() }
    update(request)
    if (!request.text) {
      input.current?.focus()
      return
    }
    const control = new AbortController()
    controller.current = control
    setBusy(true)
    const timeout = window.setTimeout(() => control.abort('timeout'), 50000)
    try {
      const { result: personal, hint } = recall(request, lessons)
      // Respostas da IA fora da memória compartilhada são reaproveitadas deste navegador.
      const earlier = hint
        ? undefined
        : [...history, ...favs].find(
            (x) => x.result.source === 'ai' && !x.result.version && keyOf(x.q) === keyOf(request),
          )?.result
      const response =
        personal ??
        earlier ??
        (await api<Result>(
          'translations',
          {
            ...request,
            hint: hint && { text: hint.text, translation: hint.translation },
          },
          control.signal,
        ))
      if (control.signal.aborted) return
      setResult(response)
      setVoted(
        response.version
          ? read<boolean | undefined>('vote.' + response.version, undefined)
          : undefined,
      )
      if (keep && !response.uncertain)
        record('history', prepend(history, { q: request, result: response }))
    } catch (e) {
      if (control.signal.reason === 'timeout')
        setError('A tradução demorou mais do que o esperado.')
      else if (!control.signal.aborted)
        setError(
          e instanceof TypeError
            ? 'Sem conexão com o tradutor. Verifique a rede e tente novamente.'
            : (e as Error).message,
        )
    } finally {
      clearTimeout(timeout)
      if (control === controller.current) setBusy(false)
    }
  }
  function useTerm(term: string, from = 'auto') {
    navigate('Tradutor')
    void translate({ ...q, from, fromDetail: '', text: term })
  }
  // Refaz sozinho só o que é gratuito. Uma nova consulta à IA depende do botão Traduzir.
  function change(next: Query) {
    if (next.text.trim() && (result?.source === 'dictionary' || result?.source === 'personal'))
      void translate(next)
    else update(next)
  }
  function swap() {
    const to = q.from === 'auto' ? result?.origin : q.from
    if (!to || to === 'auto') {
      info('Selecione a origem ou traduza primeiro para inverter.')
      return
    }
    change({
      from: q.to,
      to,
      fromDetail: q.toDetail,
      toDetail: q.fromDetail,
      text: result && !result.uncertain ? result.translation.slice(0, 500) : q.text,
    })
  }
  function speak(s: string) {
    if (!s || !window.speechSynthesis) {
      info('Áudio indisponível neste dispositivo.')
      return
    }
    speechSynthesis.cancel()
    const voice = new SpeechSynthesisUtterance(s)
    voice.lang = 'pt-BR'
    voice.rate = 0.95
    voice.onerror = () => info('Não foi possível reproduzir o áudio.')
    speechSynthesis.speak(voice)
  }
  async function vote(positive: boolean) {
    if (!result?.version || voting) return
    const selected = controller.current
    setVoting(true)
    try {
      await api('votes', { positive, version: result.version })
      if (controller.current === selected) setVoted(positive)
      write('vote.' + result.version, positive)
      info(
        positive
          ? 'Obrigado pela avaliação!'
          : 'Obrigado! Se souber o sentido, clique em Sugerir correção.',
      )
    } catch (e) {
      info((e as Error).message)
    } finally {
      setVoting(false)
    }
  }
  function toggleFav(item: Item) {
    const exists = favs.some((i) => keyOf(i.q) === keyOf(item.q))
    record('favs', exists ? favs.filter((i) => keyOf(i.q) !== keyOf(item.q)) : prepend(favs, item))
    info(exists ? 'Removido dos favoritos' : 'Salvo nos favoritos deste navegador')
  }
  const found = (s: string) => clean(s).includes(clean(search))
  const items = (page === 'Favoritos' ? favs : history).filter((i) =>
    found(i.q.text + ' ' + i.result.translation),
  )
  const entries = dict.filter((e) =>
    found([e.term, e.definition, e.uf, name(e.uf), ...e.variants].join(' ')),
  )
  const random = () => {
    const choices = dict.filter((x) => x.term !== q.text)
    const term = choices[Math.floor(Math.random() * choices.length)]?.term || 'Tri'
    useTerm(term)
  }
  return (
    <>
      <header className="site">
        <div className="bar">
          <button
            className="logo"
            aria-label="TraduGíria, início"
            onClick={() => {
              navigate('Tradutor')
              update(initial)
            }}
          >
            <img src="/logo.svg" width="42" height="42" alt="" />
            Tradu<span>Gíria</span>
          </button>
          <nav aria-label="Principal">
            {tabs.map(([title, Img]) => (
              <button
                key={title}
                aria-current={page === title ? 'page' : undefined}
                onClick={() => navigate(title)}
              >
                <Img />
                <span>{title}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main>
        {page === 'Tradutor' ? (
          <>
            <section className="hero">
              <h1>
                Tradutor de{' '}
                <span>
                  gírias
                  <svg viewBox="0 0 148 12" aria-hidden="true">
                    <path d="M2 9Q72 -4 146 7Q80 3 17 12Z" fill="currentColor" />
                  </svg>
                </span>
              </h1>
              <p>Descubra como se fala de um canto ao outro do Brasil.</p>
            </section>
            <section aria-label="Tradutor" className="translator">
              <div className="selectors">
                <Region
                  origin
                  id={q.from}
                  detail={q.fromDetail}
                  choose={(from, fromDetail) => change({ ...q, from, fromDetail })}
                />
                <button
                  className="swap"
                  aria-label="Inverter regiões"
                  title="Inverter regiões"
                  onClick={swap}
                >
                  <ArrowRightLeft size={20} />
                </button>
                <Region
                  id={q.to}
                  detail={q.toDetail}
                  choose={(to, toDetail) => change({ ...q, to, toDetail })}
                />
              </div>
              <div className="panels">
                <div className="input panel">
                  <textarea
                    ref={input}
                    aria-label="Expressão original"
                    maxLength={500}
                    rows={4}
                    placeholder="Digite uma gíria ou frase..."
                    value={q.text}
                    onChange={(e) => update({ ...q, text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        void translate()
                      }
                    }}
                  />
                  {q.text && (
                    <div className="clear">
                      <Icon
                        label="Limpar"
                        click={() => {
                          update({ ...q, text: '' })
                          input.current?.focus()
                        }}
                      >
                        <X />
                      </Icon>
                    </div>
                  )}
                  <div className="tools">
                    <Icon label="Ouvir original" click={() => speak(q.text)} disabled={!q.text}>
                      <Volume2 />
                    </Icon>
                    {q.text.length >= 400 && (
                      <small aria-live="polite">{q.text.length} / 500</small>
                    )}
                    <button className="primary" disabled={busy} onClick={() => translate()}>
                      {busy ? 'Traduzindo' : 'Traduzir'}
                      {busy ? <LoaderCircle className="spin" /> : <ArrowRight />}
                    </button>
                  </div>
                </div>
                <div className="output panel" aria-live="polite" aria-busy={busy}>
                  {busy ? (
                    <div className="placeholder">Traduzindo…</div>
                  ) : error ? (
                    <div className="problem">
                      <Info />
                      <div>
                        {error}
                        <br />
                        <button className="link" onClick={() => translate()}>
                          Tentar novamente
                        </button>
                      </div>
                    </div>
                  ) : result ? (
                    <>
                      {result.correction && (
                        <button
                          className="link correction"
                          onClick={() => translate({ ...q, text: result.correction! })}
                        >
                          <span>Você quis dizer “{result.correction}”?</span>{' '}
                          <ArrowUpRight size={16} />
                        </button>
                      )}
                      <div className="answer">{result.translation}</div>
                    </>
                  ) : (
                    <div className="placeholder">Tradução</div>
                  )}
                  {result && (
                    <div className="source">
                      {result.uncertain ? <Info size={15} /> : <Check size={15} />}
                      {result.source === 'personal'
                        ? 'Você ensinou'
                        : result.source === 'suggestion' && !result.correction
                          ? 'Sem resposta segura'
                          : result.uncertain
                            ? 'Interpretação possível'
                            : result.source === 'cache' || result.source === 'ai'
                              ? 'Resposta da IA, pode errar'
                              : 'Do dicionário'}
                    </div>
                  )}
                  <div className="tools">
                    <Icon
                      label="Ouvir tradução"
                      click={() => speak(result!.translation)}
                      disabled={!result}
                    >
                      <Volume2 />
                    </Icon>
                    <span className="grow" />
                    <button
                      className="link teach-button"
                      aria-label="Ensinar tradução"
                      disabled={busy}
                      onClick={() => setTeaching(true)}
                    >
                      <GraduationCap size={18} /> Ensinar
                    </button>
                    <Icon
                      label="Copiar tradução"
                      disabled={!result}
                      click={async () => {
                        try {
                          await navigator.clipboard.writeText(result!.translation)
                          setCopied(true)
                          info('Tradução copiada')
                        } catch {
                          info('Selecione a tradução para copiar.')
                        }
                      }}
                    >
                      {copied ? <Check /> : <Copy />}
                    </Icon>
                    <Icon
                      label={favorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                      disabled={!result}
                      active={favorite}
                      click={() => toggleFav({ q, result: result! })}
                    >
                      {favorite ? <BookmarkCheck /> : <Bookmark />}
                    </Icon>
                  </div>
                </div>
              </div>
            </section>
            {result ? (
              <section className="details">
                <div className="heading">
                  <h2>
                    <Lightbulb /> Por dentro da frase
                  </h2>
                  {result.version && (
                    <div className="votes">
                      <span>Esta tradução ajudou?</span>
                      {[true, false].map((like) => (
                        <Icon
                          key={String(like)}
                          label={like ? 'Sim' : 'Não'}
                          disabled={voting}
                          active={voted === like}
                          click={() => vote(like)}
                        >
                          {like ? <ThumbsUp /> : <ThumbsDown />}
                        </Icon>
                      ))}
                    </div>
                  )}
                </div>
                <p>{result.explanation}</p>
                {result.meanings.map((m, i) => (
                  <p key={i}>
                    <b>{m.term}</b> · {m.definition}
                  </p>
                ))}
                {result.source !== 'personal' && (
                  <button
                    className="link suggest-link"
                    onClick={() => {
                      const unknown = result.source === 'suggestion' && !result.correction
                      setSuggesting({
                        term: (result.meanings[0]?.term ?? q.text).slice(0, 80),
                        uf: regions.get(q.from)?.uf ?? regions.get(result.origin)?.uf ?? '',
                        current: unknown ? undefined : result.translation,
                      })
                    }}
                  >
                    <MessageSquarePlus size={17} />
                    {result.source === 'suggestion' && !result.correction
                      ? 'Sugerir o que significa'
                      : 'Sugerir correção'}
                  </button>
                )}
                {result.alternatives.length > 0 && (
                  <>
                    <h3>Outras interpretações</h3>
                    {result.alternatives.map((m, i) => (
                      <p key={i}>{m.definition}</p>
                    ))}
                  </>
                )}
              </section>
            ) : (
              <div className="chips">
                <b>Experimente</b>
                {examples.map((x) => (
                  <button key={x} onClick={() => useTerm(x)}>
                    {x}
                  </button>
                ))}
                <button onClick={random} className="random">
                  <Shuffle size={16} />
                  Surpreenda-me
                </button>
              </div>
            )}
            <section className="feature">
              <div className="feature-text">
                <div className="eyebrow">
                  <Sparkles size={16} /> Gíria em destaque
                </div>
                <div className="featured-term">
                  <h2>{highlight.term}</h2>
                  <span>{highlight.state}</span>
                </div>
                <p>{highlight.definition}</p>
                <div className="quote">“{highlight.example}”</div>
                <button onClick={() => useTerm(highlight.term, highlight.uf)} className="link">
                  Traduzir expressão <ArrowRight size={16} />
                </button>
              </div>
              <img
                className="art"
                alt={highlight.alt}
                src={highlight.art}
                // Sem o desenho, o texto e o botão continuam no lugar.
                onError={(e) => e.currentTarget.style.setProperty('display', 'none')}
              />
            </section>
          </>
        ) : (
          <>
            <div className="page-title">
              <button className="link" onClick={() => navigate('Tradutor')}>
                <ArrowLeft size={17} /> Tradutor
              </button>
              <h1>{page}</h1>
              <p>
                {page === 'Dicionário'
                  ? 'Explore expressões brasileiras. Uma gíria pode ser usada em mais de uma região.'
                  : 'Somente neste navegador. Limpar os dados do site apaga os itens salvos.'}
              </p>
            </div>
            <div className="listbar">
              <div className="search">
                <Search />
                <input
                  placeholder="Buscar expressão"
                  aria-label="Buscar expressão"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button onClick={() => setSearch('')} aria-label="Limpar busca">
                    <X />
                  </button>
                )}
              </div>
              {page === 'Dicionário' && (
                <button className="link" onClick={() => setSuggesting({ term: search, uf: '' })}>
                  <MessageSquarePlus size={17} /> Sugerir gíria
                </button>
              )}
              {page === 'Histórico' && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={keep}
                      onChange={() => {
                        write('keep', !keep)
                        setKeep(!keep)
                      }}
                    />{' '}
                    Guardar histórico
                  </label>
                  <button
                    className="link"
                    onClick={() => {
                      if (confirm('Apagar todo o histórico deste navegador?')) record('history', [])
                    }}
                  >
                    Limpar histórico
                  </button>
                </>
              )}
            </div>
            {page === 'Dicionário' ? (
              <div className="grid">
                {entries.map((e, i) => (
                  <button
                    key={i}
                    className="tile"
                    onClick={() => useTerm(e.term, regions.has(e.uf) ? e.uf : 'auto')}
                  >
                    <small>
                      {name(e.uf)}
                      {e.source === 'ai' ? ' · IA' : ''}
                    </small>
                    <h2>
                      {e.term} <ArrowUpRight />
                    </h2>
                    <p>{e.definition}</p>
                    {e.example && <em>“{e.example}”</em>}
                  </button>
                ))}
                {!entries.length && (
                  <p>
                    {failed ? (
                      <button className="link" onClick={loadDict}>
                        Tentar carregar novamente
                      </button>
                    ) : dict.length ? (
                      'Nenhuma expressão encontrada.'
                    ) : (
                      'Carregando…'
                    )}
                  </p>
                )}
              </div>
            ) : (
              <div className="items">
                {items.map((item) => (
                  <div key={keyOf(item.q)} className="item">
                    <button
                      onClick={() => {
                        navigate('Tradutor')
                        update(item.q)
                        const current = recall(item.q, lessons).result ?? item.result
                        setResult(current)
                        setVoted(read('vote.' + current.version, undefined))
                      }}
                    >
                      <small>
                        {name(item.q.from)} → {name(item.q.to)}
                      </small>
                      <h3>{item.q.text}</h3>
                      <p>{item.result.translation}</p>
                    </button>
                    <Icon
                      label="Remover"
                      click={() =>
                        page === 'Favoritos'
                          ? toggleFav(item)
                          : record(
                              'history',
                              history.filter((x) => keyOf(x.q) !== keyOf(item.q)),
                            )
                      }
                    >
                      <Trash2 />
                    </Icon>
                  </div>
                ))}
                {!items.length && (
                  <p>
                    {search
                      ? 'Nenhum resultado.'
                      : page === 'Histórico'
                        ? 'As consultas que você fizer aparecerão aqui.'
                        : 'Use o marcador de uma tradução para salvá-la aqui.'}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </main>
      <footer>
        <span>
          <Globe2 size={15} /> Português brasileiro
        </span>
        <div>
          <button onClick={() => setSuggesting({ term: '', uf: '' })}>Sugerir gíria</button>
          <a href="/privacidade">Política de Privacidade</a>
          <a href="/termos-de-uso">Termos de Uso</a>
        </div>
      </footer>
      {teaching && (
        <Teach q={q} lessons={lessons} change={changeLessons} close={() => setTeaching(false)} />
      )}
      {suggesting && <Suggest draft={suggesting} close={() => setSuggesting(undefined)} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  location.pathname.replace(/\/$/, '') === '/admin' ? (
    <Suspense>
      <Admin />
    </Suspense>
  ) : ['/privacidade', '/termos-de-uso'].includes(location.pathname.replace(/\/$/, '')) ? (
    <Legal privacy={location.pathname.startsWith('/privacidade')} />
  ) : (
    <App />
  ),
)
