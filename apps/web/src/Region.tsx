import { useState, useMemo, useRef, useEffect } from 'react'
import {
  Check,
  Search,
  ChevronDown,
  SlidersHorizontal,
  Globe2,
  MapPin,
  X,
  ChevronRight,
} from 'lucide-react'
import { places, name, clean, states } from '../../../packages/contracts/src/index.js'
type Props = {
  id: string
  detail: string
  origin?: boolean
  choose: (id: string, detail: string) => void
}
export function Region({ id, detail, origin, choose }: Props) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(''),
    [filters, setFilters] = useState(false)
  const [uf, setUf] = useState(''),
    [kind, setKind] = useState(''),
    [custom, setCustom] = useState(''),
    [chosen, setChosen] = useState(id)
  const ref = useRef<HTMLDivElement>(null),
    toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const dismiss = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [open])
  const list = useMemo(() => {
    const t = clean(text)
    return places
      .filter(
        (p) =>
          (!filters || ((!uf || p.uf === uf) && (!kind || kind === p.kind))) &&
          (!t || t.split(' ').every((word) => p.search.includes(word))),
      )
      .sort(
        (a, b) =>
          Number(clean(b.label) === t || (b.uf.toLowerCase() === t && b.kind === 'Estado')) -
          Number(clean(a.label) === t || (a.uf.toLowerCase() === t && a.kind === 'Estado')),
      )
      .slice(0, 80)
  }, [text, uf, kind, filters])
  function show() {
    setText('')
    setUf('')
    setKind('')
    setFilters(!!detail)
    setCustom(detail)
    setChosen(id)
    setOpen(!open)
  }
  function select(next: string, value = '') {
    choose(next, value.trim())
    setOpen(false)
    toggle.current?.focus()
  }
  const automatic = id === 'auto'
  const label = name(id)
  return (
    <div
      ref={ref}
      className={'region ' + (origin ? 'from' : 'to')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <button
        className="region-toggle"
        ref={toggle}
        aria-expanded={open}
        aria-label={(origin ? 'Origem: ' : 'Destino: ') + label}
        onClick={show}
      >
        {automatic ? <Globe2 size={18} /> : <MapPin size={18} />}
        <span>
          {label}
          {detail ? ' · ' + detail : ''}
        </span>
        <ChevronDown size={17} />
      </button>
      {open && (
        <div className="popover">
          <div className="search">
            <Search />
            <input
              autoFocus
              aria-label="Buscar região"
              placeholder="Buscar estado, cidade ou grupo"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && list[0])
                  filters ? setChosen(list[0].id) : select(list[0].id)
              }}
            />
            <button title="Fechar" onClick={() => setOpen(false)}>
              <X />
            </button>
          </div>
          <button className="refine" aria-expanded={filters} onClick={() => setFilters(!filters)}>
            <SlidersHorizontal size={16} /> Refinar região e contexto <ChevronRight size={16} />
          </button>
          {filters && (
            <div className="filter-row">
              <select aria-label="UF" value={uf} onChange={(e) => setUf(e.target.value)}>
                <option value="">Todas as UFs</option>
                {states.map(([u]) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
              <select aria-label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">Todos os tipos</option>
                {['Estado', 'Cidade', 'Região', 'Zona', 'Bairro', 'Área', 'Grupo'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
          )}
          <div className={'places ' + (filters ? 'short' : '')}>
            {origin && !text && !filters && (
              <button onClick={() => select('auto')}>
                <Globe2 />
                Detectar origem {automatic && <Check />}
              </button>
            )}
            {list.map((p) => (
              <button
                key={p.id}
                className={chosen === p.id ? 'chosen' : ''}
                onClick={() => (filters ? setChosen(p.id) : select(p.id))}
              >
                <span>
                  {p.label}
                  <small>{p.kind === 'Cidade' ? p.detail : p.kind + ' · ' + p.detail}</small>
                </span>
                {chosen === p.id && <Check />}
              </button>
            ))}
            {!list.length && (
              <p>Nenhum resultado. Selecione uma cidade e adicione um contexto em “Refinar”.</p>
            )}
          </div>
          {filters && (
            <div className="apply">
              <b>{name(chosen)}</b>
              <input
                aria-label="Contexto opcional"
                value={custom}
                maxLength={48}
                placeholder="Bairro, zona ou grupo (opcional)"
                onChange={(e) => setCustom(e.target.value)}
              />
              <button className="primary" onClick={() => select(chosen, custom)}>
                Aplicar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
