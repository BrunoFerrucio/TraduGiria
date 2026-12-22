import { useState } from 'react'
import {
  Check,
  CircleAlert,
  CircleCheck,
  CircleX,
  LoaderCircle,
  Pencil,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { Managed, Suggestion } from '../../../packages/contracts/src/index.js'

type Request = <T>(route: string, method?: string, body?: unknown) => Promise<T>
type Props = {
  rows: Suggestion[]
  entries: Managed[]
  uf: string
  ai: boolean
  place: (uf: string) => string
  request: Request
  reload: () => Promise<void>
  info: (message: string) => void
  open: (suggestion: Suggestion) => void
}
const verdicts = {
  certa: ['Parece certa', CircleCheck],
  duvidosa: ['Não encontrei confirmação', CircleAlert],
  errada: ['Parece errada', CircleX],
} as const
const chunk = 4
// Média medida com buscas reais, em dólares por gíria.
const price = 0.015
const cost = (n: number) =>
  'cerca de US$ ' +
  (n * price).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function Queue({ rows, entries, uf, ai, place, request, reload, info, open }: Props) {
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState('')
  const [asking, setAsking] = useState(false)
  const [theme, setTheme] = useState('')
  const [amount, setAmount] = useState(10)
  const selected = rows.filter((r) => chosen.includes(r.id))
  const unchecked = (selected.length ? selected : rows).filter((r) => !r.check)
  const good = rows.filter((r) => r.check?.verdict === 'certa')

  async function run(label: string, work: () => Promise<string>) {
    setBusy(label)
    try {
      info(await work())
    } catch (e) {
      info((e as Error).message)
    } finally {
      await reload()
      setBusy('')
    }
  }
  async function verify(ids: string[]) {
    for (let i = 0; i < ids.length; i += chunk) {
      setBusy(`Validando ${Math.min(i + chunk, ids.length)} de ${ids.length}…`)
      await request('suggestions/check', 'POST', { ids: ids.slice(i, i + chunk) })
    }
  }
  const approve = (list: Suggestion[]) =>
    run('Aprovando…', async () => {
      const { approved, failed } = await request<{
        approved: string[]
        failed: { term: string; reason: string }[]
      }>('suggestions/approve', 'POST', { ids: list.slice(0, 50).map((r) => r.id) })
      setChosen([])
      return failed.length
        ? `${plural(approved.length, 'aprovada', 'aprovadas')}. “${failed[0].term}” ficou na fila: ${failed[0].reason}`
        : approved.length === 1
          ? `“${approved[0]}” aprovada. Já vale para todos.`
          : `${approved.length} aprovadas. Já valem para todos.`
    })
  const decline = (list: Suggestion[]) =>
    run('Recusando…', async () => {
      await request('suggestions/decline', 'POST', { ids: list.slice(0, 50).map((r) => r.id) })
      setChosen([])
      return plural(list.length, 'sugestão recusada.', 'sugestões recusadas.')
    })
  const discover = () =>
    run('Pesquisando na internet…', async () => {
      setAsking(false)
      const { ids } = await request<{ ids: string[] }>('suggestions/discover', 'POST', {
        uf: uf || 'RS',
        theme,
        amount,
      })
      if (!ids.length) return 'Não encontrei gírias novas. Tente outro tema ou estado.'
      await verify(ids)
      return `${plural(ids.length, 'gíria encontrada e validada', 'gírias encontradas e validadas')}. Falta você confirmar.`
    })

  return (
    <>
      <div className="queue-bar">
        {busy ? (
          <p role="status">
            <LoaderCircle className="spin" size={18} /> {busy}
          </p>
        ) : selected.length ? (
          <>
            <b>{plural(selected.length, 'selecionada', 'selecionadas')}</b>
            <button className="link" onClick={() => approve(selected)}>
              <Check size={16} /> Aprovar
            </button>
            <button className="link" onClick={() => decline(selected)}>
              <X size={16} /> Recusar
            </button>
            {ai && !!unchecked.length && (
              <button
                className="link"
                onClick={() =>
                  run('Validando…', async () => {
                    await verify(unchecked.map((r) => r.id))
                    return 'Validação concluída. A decisão é sua.'
                  })
                }
              >
                <ShieldCheck size={16} /> Validar com IA ({cost(unchecked.length)})
              </button>
            )}
            <button className="link quiet" onClick={() => setChosen([])}>
              Limpar seleção
            </button>
          </>
        ) : (
          <>
            {ai ? (
              <>
                <button className="link" aria-expanded={asking} onClick={() => setAsking(!asking)}>
                  <Search size={16} /> Pesquisar gírias com IA
                </button>
                {!!unchecked.length && (
                  <button
                    className="link"
                    onClick={() =>
                      run('Validando…', async () => {
                        await verify(unchecked.map((r) => r.id))
                        return 'Validação concluída. A decisão é sua.'
                      })
                    }
                  >
                    <ShieldCheck size={16} /> Validar todas com IA ({unchecked.length},{' '}
                    {cost(unchecked.length)})
                  </button>
                )}
              </>
            ) : (
              <p>A pesquisa com IA está desligada. Você pode decidir por conta própria.</p>
            )}
            {!!good.length && (
              <button
                className="link"
                onClick={() => setChosen(good.slice(0, 50).map((r) => r.id))}
              >
                <CircleCheck size={16} /> Selecionar as que parecem certas ({good.length})
              </button>
            )}
          </>
        )}
      </div>
      {asking && !busy && (
        <form
          className="queue-ask"
          onSubmit={(e) => {
            e.preventDefault()
            void discover()
          }}
        >
          <p>
            A IA busca gírias novas de <b>{place(uf || 'RS')}</b> e valida cada uma em outra busca.
            Nada é publicado sem você confirmar. Para mudar o lugar, use o filtro de estado.
          </p>
          <label>
            <span>
              Tema <i>opcional</i>
            </span>
            <input
              maxLength={80}
              placeholder="Ex.: comida, futebol, fronteira"
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
            />
          </label>
          <label>
            Quantas
            <select value={amount} onChange={(e) => setAmount(Number(e.target.value))}>
              {[5, 10, 15].map((n) => (
                <option key={n} value={n}>
                  Até {n}
                </option>
              ))}
            </select>
          </label>
          <button className="primary">Pesquisar e validar</button>
          <small>Custa {cost(amount + 3)}, dentro do limite diário.</small>
        </form>
      )}
      {!rows.length ? (
        <div className="admin-empty">
          <p>Nenhuma sugestão para avaliar.</p>
        </div>
      ) : (
        <table className="admin-table queue">
          <thead>
            <tr>
              <th scope="col">
                <input
                  type="checkbox"
                  aria-label="Selecionar todas"
                  disabled={!!busy}
                  checked={selected.length === Math.min(rows.length, 50)}
                  onChange={(e) =>
                    setChosen(e.target.checked ? rows.slice(0, 50).map((r) => r.id) : [])
                  }
                />
              </th>
              <th scope="col">Gíria</th>
              <th scope="col">Significa</th>
              <th scope="col">Validação</th>
              <th scope="col">
                <span className="hidden-label">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const now = r.fixes && entries.find((e) => e.id === r.fixes)
              const [label, Icon] = r.check ? verdicts[r.check.verdict] : []
              const links = [
                ...new Set([...r.sources, r.check?.source].filter(Boolean)),
              ] as string[]
              return (
                <tr key={r.id}>
                  <td className="pick">
                    <input
                      type="checkbox"
                      aria-label={'Selecionar ' + r.entry.term}
                      disabled={!!busy}
                      checked={chosen.includes(r.id)}
                      onChange={(e) =>
                        setChosen(
                          e.target.checked ? [...chosen, r.id] : chosen.filter((id) => id !== r.id),
                        )
                      }
                    />
                  </td>
                  <th scope="row">
                    {r.entry.term}
                    <small>{place(r.entry.uf)}</small>
                    <small>
                      {r.origin === 'pesquisa' ? 'Da pesquisa' : now ? 'Correção' : 'Do público'}
                      {r.count > 1 && ` · ${r.count} pedidos`}
                    </small>
                  </th>
                  <td className="means">
                    {r.entry.equivalent}
                    {now && <small>Hoje: {now.equivalent}</small>}
                    {r.entry.definition && <small>{r.entry.definition}</small>}
                    {r.note && <small>“{r.note}”</small>}
                  </td>
                  <td className="opinion">
                    {r.check && Icon ? (
                      <>
                        <span className={'verdict ' + r.check.verdict}>
                          <Icon size={16} /> {label}
                        </span>
                        <small>{r.check.reason}</small>
                        {r.check.better && <small>Seria: {r.check.better}</small>}
                      </>
                    ) : (
                      <small>Ainda não validada</small>
                    )}
                    {links.map((url) => (
                      <a key={url} href={url} target="_blank" rel="noreferrer noopener">
                        {new URL(url).hostname.replace(/^www\./, '')}
                      </a>
                    ))}
                  </td>
                  <td className="acts">
                    <button
                      className="icon"
                      aria-label={'Aprovar ' + r.entry.term}
                      title="Aprovar"
                      disabled={!!busy}
                      onClick={() => approve([r])}
                    >
                      <Check />
                    </button>
                    <button
                      className="icon"
                      aria-label={'Corrigir ' + r.entry.term}
                      title="Corrigir"
                      disabled={!!busy}
                      onClick={() => open(r)}
                    >
                      <Pencil />
                    </button>
                    <button
                      className="icon"
                      aria-label={'Recusar ' + r.entry.term}
                      title="Recusar"
                      disabled={!!busy}
                      onClick={() => decline([r])}
                    >
                      <X />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}
