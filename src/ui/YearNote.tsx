import { useState } from 'react'
import type { CoreData, PopRow } from '../data'
import { fmt, t } from '../i18n'
import { DROUGHT_PLAIN } from '../modes'

const PLACE_COLOR: Record<PopRow['place'], string> = { jjr: '#8f3e31', estero: '#e29a58' } // one warm hue family, dark vs light

function Src({ url, label }: { url?: string; label: string }) {
  return url && /^https?:\/\//.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a> : <>{label}</>
}

/** Línea del tiempo: for a past year this card takes La Gaceta's place. Only that year's measured numbers. */
export function YearNote({ data, setYear }: { data: CoreData; setYear: (y: number) => void }) {
  const [open, setOpen] = useState(window.innerWidth >= 1000)
  const y = data.year
  const ix = data.index
  const pop = ix?.population
  const census = pop?.years[String(y)]
  const rejected = pop?.rejected[String(y)]
  const hitos = ix?.hitos[String(y)] ?? []
  const src = (id: string) => data.manifest.sources[id]
  const s = data.stats
  const years = Object.keys(pop?.years ?? {}).map(Number).sort((a, b) => a - b)
  const prev = years.filter(c => c < y).pop()
  const d = data.yearDrought
  const sats = (p?: string[]) => (p ?? []).map(x => x.replace('landsat-', 'Landsat ')).join(', ')

  return (
    <aside className={`chronicle card year-note${open ? '' : ' collapsed'}`} aria-label={`El año ${y}`}>
      <button className="card-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>El año {y}</span>
        <span className="chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="card-body">
          {hitos.map((h, i) => (
            <p key={i} className="year-hito">
              <b>★ {h.date ? new Date(h.date + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : y}.</b>{' '}
              {h.text} <small><Src url={h.source} label="fuente" /></small>
            </p>
          ))}

          <h4>¿Cuánta gente vivía aquí?</h4>
          {census ? (
            <>
              <ul className="era-locs">
                {census.rows.map(r => (
                  <li key={r.name + r.parent}>
                    <b>{r.name}</b>{pop?.places[r.place] && pop.places[r.place] !== r.name ? <> (hoy {pop.places[r.place]})</> : null},
                    municipio de {r.parent}: <b>{r.total == null ? t('no_data') : fmt(r.total)}</b> personas
                    {r.men != null && r.women != null ? <> ({fmt(r.women)} mujeres y {fmt(r.men)} hombres)</> : null}
                  </li>
                ))}
              </ul>
              <small>
                Censo de {y}: <Src url={src(census.source)?.url} label={src(census.source)?.publisher ?? 'fuente'} />
                {src(census.source)?.notes.includes('secundaria') ? ' (libro de historia, fuente secundaria)' : ''}. Nombres como se publicaron.
              </small>
            </>
          ) : rejected ? (
            <p className="legend-note">
              Hay un archivo del censo de {y}, pero sus números no cuadran ({rejected.reason}). No lo mostramos hasta corregirlo.{' '}
              <Src url={rejected.source} label="fuente" />
            </p>
          ) : (
            <p className="legend-note">
              No hay censo de {y} en el mapa (los censos se hacen cada 5 o 10 años).
              {prev != null && <> El anterior es de <button className="link-btn" onClick={() => setYear(prev)}>{prev}</button>.</>}
            </p>
          )}

          {years.length > 1 && <PopChart data={data} years={years} setYear={setYear} />}

          <h4>Lo que se midió en {y}</h4>
          <ul className="year-facts">
            {s.heat && (
              <li>
                <b>Calor:</b> en verano el suelo de las zonas llegó de {fmt(s.heat.ageb_min)} a {fmt(s.heat.ageb_max)} °C a media mañana
                ({fmt(s.heat.n_scenes)} días despejados, {sats(s.heat.platforms)}; visto desde satélite).
              </li>
            )}
            {data.yearWeather && (
              <li>
                <b>El día más caliente:</b> {fmt(data.yearWeather.hottest.tmax, 0)} °C el{' '}
                {new Date(data.yearWeather.hottest.date + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })} (NASA POWER, modelado).
              </li>
            )}
            {s.green && (
              <li>
                <b>Verde:</b> se veía verde el {fmt(s.green.city_p_green)}% de las zonas en el año ({s.green.source ?? 'satélite'}; visto desde satélite).
              </li>
            )}
            {s.wildlife && (
              <li>
                <b>Fauna:</b> {fmt(s.wildlife.total)} animales reportados en iNaturalist, de {fmt(s.wildlife.species)} especies.
              </li>
            )}
            {s.work && (
              <li>
                <b>{t('m_work')}:</b> {fmt(s.work.total)} negocios con local en el directorio DENUE (edición {s.work.edition.slice(5)}/{s.work.edition.slice(0, 4)}).
              </li>
            )}
            {s.water?.rights && (
              <li>
                <b>Agua:</b> {fmt(s.water.rights.n)} pozos y tomas con permiso para {fmt(s.water.rights.hm3)} millones de m³ al año (REPDA, corte {s.water.rights.snapshot.slice(5)}/{s.water.rights.snapshot.slice(0, 4)}).
              </li>
            )}
            {d && (
              <li>
                <b>Sequía:</b> {d.n_drought ? `${fmt(d.n_drought)} de ${fmt(d.n)} reportes con sequía` : `ninguno de los ${fmt(d.n)} reportes tuvo sequía`};
                lo peor: {DROUGHT_PLAIN[d.worst].toLowerCase()} (Monitor de Sequía, SMN).
              </li>
            )}
            {s.campo?.siap && (
              <li>
                <b>{t('m_campo')}:</b> Guasave sembró {fmt(s.campo.siap.mun['011']?.totals.sem)} ha y Ahome {fmt(s.campo.siap.mun['001']?.totals.sem)} ha (SIAP, municipios completos).
              </li>
            )}
            {!s.heat && !s.green && !s.wildlife && !s.work && !s.water && !d && !s.campo?.siap && !data.yearWeather && (
              <li className="legend-note">De este año no hay datos abiertos de satélite, fauna, negocios, agua ni campo.</li>
            )}
          </ul>
          <p className="legend-note">
            Las zonas son las de hoy (INEGI, Marco Geoestadístico 2025): {y < 2021 ? `en ${y} no existían como municipio. ` : ''}los números de satélite,
            fauna, negocios y pozos de {y} se acomodaron en ellas.
          </p>
        </div>
      )}
    </aside>
  )
}

/** Population of every census on file, as bars split by place; the year on screen is outlined. */
function PopChart({ data, years, setYear }: { data: CoreData; years: number[]; setYear: (y: number) => void }) {
  const pop = data.index!.population
  const max = Math.max(...years.map(y => pop.years[String(y)].total ?? 0))
  const W = 300, H = 110, pad = 14, bw = Math.min(22, (W - 8) / years.length - 4)
  const x = (i: number) => 4 + i * ((W - 8) / years.length) + ((W - 8) / years.length - bw) / 2
  const h = (v: number) => ((H - pad - 14) * v) / (max || 1)
  return (
    <figure className="pop-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Población en cada censo: ${years.map(y => `${y}: ${fmt(pop.years[String(y)].total)}`).join(', ')}`}>
        {years.map((y, i) => {
          const rows = pop.years[String(y)].rows
          let top = H - pad
          const on = y === data.year
          return (
            <g key={y} className={`pop-bar${on ? ' on' : ''}`} onClick={() => setYear(y)} role="button" tabIndex={-1}>
              <title>{`${y}: ${fmt(pop.years[String(y)].total)} personas`}</title>
              <rect x={x(i) - 2} y={0} width={bw + 4} height={H} fill="transparent" />
              {rows.map(r => {
                const hh = h(r.total ?? 0)
                top -= hh
                return <rect key={r.place} x={x(i)} y={top} width={bw} height={hh} fill={PLACE_COLOR[r.place]} />
              })}
              {on && <rect x={x(i) - 2} y={top - 2} width={bw + 4} height={H - pad - top + 2} fill="none" stroke="currentColor" strokeWidth={1.5} />}
              <text x={x(i) + bw / 2} y={H - 3} textAnchor="middle" fontSize="8.5">{`'${String(y).slice(2)}`}</text>
            </g>
          )
        })}
      </svg>
      <figcaption className="legend-note">
        <span className="sw" style={{ background: PLACE_COLOR.jjr }} /> {pop.places.jjr}{' '}
        <span className="sw" style={{ background: PLACE_COLOR.estero }} /> {pop.places.estero} · personas en cada censo (toca una barra para ir a ese año)
        {Object.keys(pop.rejected).length > 0 && <>. Sin barra: {Object.keys(pop.rejected).join(', ')} (sus números no cuadran)</>}.
      </figcaption>
    </figure>
  )
}
