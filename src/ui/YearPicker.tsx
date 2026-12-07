import { useEffect, useMemo, useRef, useState } from 'react'
import { dataYears, nearestDataYear, type YearIndex, type YearSummary } from '../data'
import { ANTES_YEAR } from '../era'
import { fmt } from '../i18n'

const yearLabel = (y: YearSummary) =>
  y.view === 'hoy' ? 'hoy' : y.view === 'antes' ? 'Antes de ser Municipio' : y.pop != null ? `${fmt(y.pop)} habitantes` : ''

/** Línea del tiempo: ◀ year ▶ next to the style switch. The year opens a list with a box to type a year.
 *  Only years with something real on file are offered (no census, hito or measured data → not listed). */
export function YearPicker({ index, year, current: cur, setYear }: { index: YearIndex | null; year: number; current: number; setYear: (y: number) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const current = index?.current ?? cur
  const first = index?.first ?? Math.min(year, ANTES_YEAR)
  // without the index (pipeline not run yet) there are still today and 2020
  const years: YearSummary[] = useMemo(() => (index ? dataYears(index).reverse() : null) ?? [
    { year: current, view: 'hoy', modes: {}, pop: null, census: false, rejected: false, hitos: 0 },
    { year: ANTES_YEAR, view: 'antes', modes: {}, pop: null, census: false, rejected: false, hitos: 0 },
  ], [index, current])
  const valid = (y: number) => years.some(s => s.year === y)

  useEffect(() => {
    if (!open) return
    setQ('')
    requestAnimationFrame(() => {
      input.current?.focus()
      list.current?.querySelector<HTMLElement>('.on')?.scrollIntoView({ block: 'center' })
    })
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const digits = q.replace(/\D/g, '').slice(0, 4)
  const shown = digits ? years.filter(y => String(y.year).startsWith(digits)) : years
  const typed = digits.length === 4 ? Number(digits) : null
  const outside = typed != null && (typed < first || typed > current)
  const near = typed != null && !outside && !valid(typed) ? nearestDataYear(index, typed) : null
  const msg = outside ? `Escribe un año entre ${first} y ${current}.`
    : near != null ? `De ${typed} no hay datos. El año más cercano con datos es ${near}; presiona Enter para ir.`
    : digits && !shown.length ? 'Ningún año con datos empieza así.' : ''

  const go = (y: number) => {
    setOpen(false)
    if (y !== year) setYear(y)
  }
  // ◀ ▶ jump to the previous / next year that has data
  const prevY = years.find(s => s.year < year)?.year
  const nextY = years.slice().reverse().find(s => s.year > year)?.year
  const decades = new Map<number, YearSummary[]>()
  for (const y of shown) {
    const d = Math.floor(y.year / 10) * 10
    decades.set(d, [...(decades.get(d) ?? []), y])
  }

  return (
    <div className="year-picker" ref={box}>
      <div className="skin-toggle year-toggle" role="group" aria-label="Año del mapa">
        <button className="year-step" aria-label={prevY != null ? `Año anterior con datos (${prevY})` : 'No hay años anteriores'} disabled={prevY == null} onClick={() => prevY != null && go(prevY)}>◀</button>
        <button className={`year-now${open ? ' on' : ''}`} aria-haspopup="dialog" aria-expanded={open}
          aria-label={`Año del mapa: ${year === current ? `hoy (${year})` : year}. Cambiar de año`}
          title={year === current ? String(year) : undefined} onClick={() => setOpen(!open)}>
          {year === current ? 'Hoy' : year} <span aria-hidden="true">▾</span>
        </button>
        <button className="year-step" aria-label={nextY != null ? `Año siguiente con datos (${nextY})` : 'No hay años siguientes'} disabled={nextY == null} onClick={() => nextY != null && go(nextY)}>▶</button>
      </div>
      {open && (
        <div className="year-pop card" role="dialog" aria-label="Elegir año">
          <div className="card-body">
            <label className="year-search">
              <span>Buscar año</span>
              <input ref={input} autoFocus type="search" inputMode="numeric" autoComplete="off" placeholder="Escribe un año, por ejemplo 1990"
                value={q} onChange={e => setQ(e.target.value)} aria-describedby="year-msg"
                onKeyDown={e => {
                  if (e.key !== 'Enter') return
                  if (typed != null && valid(typed)) go(typed)
                  else if (near != null) go(near)
                  else if (shown.length === 1) go(shown[0].year)
                }} />
            </label>
            <p id="year-msg" className="year-msg" role="status">{msg || (typed != null ? 'Presiona Enter para ir.' : `Años con datos de ${first} a ${current}.`)}</p>
            <ul className="year-list" ref={list}>
              {[...decades].map(([d, ys]) => (
                <li key={d} className="year-decade">
                  <span className="year-decade-name">{d === Math.floor(current / 10) * 10 ? 'Estos años' : `Los ${d}`}</span>
                  <div className="year-grid">
                    {ys.map(y => (
                      <button key={y.year} className={`year-opt has${y.year === year ? ' on' : ''}`}
                        aria-current={y.year === year ? 'true' : undefined}
                        aria-label={`${y.year === current ? `Hoy (${y.year})` : y.year}${y.year !== current && yearLabel(y) ? `, ${yearLabel(y)}` : ''}${y.hitos ? ', con hechos de historia' : ''}`}
                        title={[y.year === current ? String(y.year) : yearLabel(y), y.hitos ? 'hechos de historia' : ''].filter(Boolean).join(' · ')}
                        onClick={() => go(y.year)}>
                        {y.year === current ? 'Hoy' : y.year}
                        {y.census && !y.rejected && <span className="year-mark census" aria-hidden="true" />}
                        {y.hitos > 0 && <span className="year-mark hito" aria-hidden="true">★</span>}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <p className="legend-note year-key">
              <span className="year-mark census" aria-hidden="true" /> año con censo · <span aria-hidden="true">★</span> hecho de historia · solo aparecen los años con datos
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
