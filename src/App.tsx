import { useEffect, useMemo, useRef, useState } from 'react'
import { loadCore, loadIndex, type Ageb, type CoreData, type Realm, type YearIndex } from './data'
import { t } from './i18n'
import { track } from './analytics'
import { useSkin } from './skin'
import { ANTES_YEAR, useYear } from './era'
import { MapView, type HoverInfo, type SightingInfo, type Tier } from './map/MapView'
import { GROUPS, type Group } from './art/critters'
import { WORK_GROUPS, type WorkGroup } from './art/work'
import { WATER_USES, type WaterUse } from './art/water'
import { SightingCard } from './ui/SightingCard'
import { Welcome } from './ui/Welcome'
import { MODES, modeState, nearestYearWith, type ModeId } from './modes'
import { Chronicle } from './ui/Chronicle'
import { Credits } from './ui/Credits'
import { Ledger } from './ui/Ledger'
import { Legend } from './ui/Legend'
import { ModeBar } from './ui/ModeBar'
import { ProvincePanel } from './ui/ProvincePanel'
import { Tooltip } from './ui/Tooltip'
import { AtlasOverlay } from './art/AtlasOverlay'
import { EraNote } from './ui/EraToggle'
import { YearNote } from './ui/YearNote'

export default function App() {
  const [year, setYear] = useYear()
  const [index, setIndex] = useState<YearIndex | null | undefined>(undefined)
  const [data, setData] = useState<CoreData | null>(null)
  const [err, setErr] = useState(false)
  // the chosen mode survives switching years (the map is rebuilt for the other year's zones)
  const [mode, setMode] = useState<ModeId>('realm')
  useEffect(() => {
    loadIndex().then(setIndex, () => setIndex(null))
  }, [])
  useEffect(() => {
    if (index === undefined) return
    let live = true
    loadCore(year, index).then(d => {
      if (!live) return
      setData(d)
      // a link or saved choice to a year without data (or out of range) opened another year: put that one in the URL
      if (year != null && d.year !== year) setYear(d.view === 'hoy' ? null : d.year)
    }, () => live && setErr(true))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, index])
  // keep showing the current year until the other one has loaded
  return data ? <Game key={data.year} data={data} year={year} setYear={setYear} mode={mode} setMode={setMode} /> : <Splash error={err} />
}

function Splash({ error }: { error: boolean }) {
  return (
    <div className="splash">
      <div className="splash-title">{t('title')}</div>
      <div className="splash-sub">{t('subtitle')}</div>
      <p>{error ? t('load_error') : t('loading')}</p>
    </div>
  )
}

function Game({ data, year, setYear, mode, setMode }: { data: CoreData; year: number | null; setYear: (y: number | null) => void; mode: ModeId; setMode: (m: ModeId) => void }) {
  const [skin, setSkin] = useSkin()
  const [hover, setHover] = useState<HoverInfo | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [tier, setTier] = useState<Tier>('realm')
  const [groups, setGroups] = useState<Set<Group>>(() => new Set(GROUPS))
  const [workGroups, setWorkGroups] = useState<Set<WorkGroup>>(() => new Set(WORK_GROUPS))
  const [waterUses, setWaterUses] = useState<Set<WaterUse>>(() => new Set(WATER_USES))
  const [sighting, setSighting] = useState<SightingInfo | null>(null)
  // a pinned card (clicked) survives hover-out; only an explicit map click or ✕ clears it
  const showSighting = (next: SightingInfo | null, explicit = false) =>
    setSighting(cur => (next ? (next.pinned || !cur?.pinned ? next : cur) : explicit || !cur?.pinned ? null : cur))

  const wealthPrimary = (data.manifest.layers[data.era === 'antes' ? 'antes_wealth' : 'wealth']?.primary as 'imu' | 'grs' | null) ?? null
  const agebById = useMemo(() => {
    const m = new Map<string, Ageb>()
    for (const f of data.agebs.features) m.set((f.properties as Ageb).cvegeo, f.properties as Ageb)
    return m
  }, [data])
  const realmById = useMemo(() => {
    const m = new Map<string, Realm>()
    for (const f of data.realms.features) m.set((f.properties as Realm).id, f.properties as Realm)
    return m
  }, [data])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      const n = Number(e.key)
      if (n >= 1 && n <= MODES.length) setMode(MODES[n - 1].id)
      if (e.key === 'Escape') setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setMode])

  // analytics: mode switches, barrios opened, and pinned animal / business cards
  const lastMode = useRef(mode)
  useEffect(() => {
    if (lastMode.current === mode) return
    lastMode.current = mode
    track({ event: 'cambio_modo', modo: mode })
  }, [mode])
  const lastSkin = useRef(skin)
  useEffect(() => {
    if (lastSkin.current === skin) return
    lastSkin.current = skin
    track({ event: 'cambio_estilo', estilo: skin })
  }, [skin])
  const lastYear = useRef(data.year)
  useEffect(() => {
    if (lastYear.current === data.year) return
    lastYear.current = data.year
    track({ event: 'cambio_anio', anio: data.year, vista: data.view })
  }, [data.year, data.view])
  useEffect(() => {
    const a = selected ? agebById.get(selected) : null
    if (a) track({ event: 'abrir_barrio', barrio: a.cvegeo, territorio: realmById.get(a.realm)?.name ?? realmById.get(a.realm)?.title ?? '' })
  }, [selected, agebById, realmById])
  useEffect(() => {
    if (!sighting?.pinned) return
    if (sighting.b) track({ event: 'ver_ficha_punto', tipo: 'negocio', grupo: sighting.b.g })
    else if (sighting.well) track({ event: 'ver_ficha_punto', tipo: 'pozo', grupo: sighting.well.u })
    else if (sighting.s) track({ event: 'ver_ficha_punto', tipo: 'animal', grupo: sighting.s.g })
  }, [sighting])

  const sel = selected ? agebById.get(selected) : null
  const yi = data.index?.years.find(y => y.year === data.year) ?? null
  const st = modeState(data.manifest, mode, data.era, yi)
  // a mode that belongs to the other view draws the plain territorios here; the banner explains why
  const otherView = st === 'only_antes' || st === 'only_municipio' || st === 'no_year'
  // Campo in 2020 and past years is only the SIAP tables of Guasave / Ahome: the map stays on the plain zones
  const sipOnly = mode === 'campo' && (data.era === 'antes' || (data.view !== 'hoy' && !data.stats.campo?.usv))
  // historia: the census population is drawn as circles over the plain zones
  const mapMode: ModeId = otherView || sipOnly || (data.view === 'historia' && mode === 'people') ? 'realm' : mode
  const legendMode: ModeId = otherView ? 'realm' : mode
  const switching = (year ?? data.index?.current ?? data.year) !== data.year
  const near = st === 'no_year' && data.index ? nearestYearWith(data.index, mode, data.year) : null
  const current = data.index?.current ?? data.year
  const goYear = (y: number) => setYear(y >= current ? null : y)

  return (
    <div className={`game mode-${mapMode} skin-${skin} era-${data.era} view-${data.view}${sel ? ' has-panel' : ''}${switching ? ' switching' : ''}`}>
      <MapView
        data={data}
        mode={mapMode}
        skin={skin}
        wealthPrimary={wealthPrimary}
        selected={selected}
        onHover={setHover}
        onSelect={setSelected}
        onTier={setTier}
        groups={groups}
        workGroups={workGroups}
        waterUses={waterUses}
        onSighting={showSighting}
      />
      <div className="fx-clouds" aria-hidden="true">
        <span /><span /><span />
      </div>
      {mapMode === 'heat' && <div className="fx-haze" aria-hidden="true" />}
      {mapMode === 'wildlife' && (
        <div className="fx-birds" aria-hidden="true">
          <span /><span /><span />
        </div>
      )}
      <div className="fx-vignette" aria-hidden="true" />
      {skin === 'atlas' && <AtlasOverlay />}

      <Ledger data={data} skin={skin} setSkin={setSkin} year={year} setYear={goYear} />
      {data.view === 'antes' ? <EraNote data={data} /> : data.view === 'hoy' ? <Chronicle data={data} /> : <YearNote data={data} setYear={goYear} />}
      {(st === 'only_antes' || st === 'only_municipio') && (
        <div className="mode-banner card era-banner" role="status">
          <strong>{t(`m_${mode}`)}</strong> — {st === 'only_antes' ? t('only_antes') : t('only_municipio')}{' '}
          <button className="era-jump" onClick={() => (st === 'only_antes' ? goYear(ANTES_YEAR) : setYear(null))} disabled={switching}>
            {st === 'only_antes' ? t('see_antes') : t('see_municipio')}
          </button>
        </div>
      )}
      {st === 'no_year' && (
        <div className="mode-banner card era-banner" role="status">
          <strong>{t(`m_${mode}`)}</strong> — {mode === 'people' ? `No hay censo de ${data.year} en el mapa.` : `Sin datos de ${data.year}.`}{' '}
          {near != null && (
            <button className="era-jump" onClick={() => goYear(near)} disabled={switching}>Ver {near >= current ? `${near} (hoy)` : near}</button>
          )}
        </div>
      )}
      {(st === 'soon' || st === 'unavailable') && (
        <div className="mode-banner card" role="status">
          <strong>{t(`m_${mode}`)}</strong> — {st === 'soon' ? t('soon') : t('unavailable')}
        </div>
      )}
      <Legend data={data} mode={legendMode} wealthPrimary={wealthPrimary} groups={groups} setGroups={setGroups} workGroups={workGroups} setWorkGroups={setWorkGroups} waterUses={waterUses} setWaterUses={setWaterUses} />
      <ModeBar manifest={data.manifest} era={data.era} yi={yi} mode={mode} setMode={setMode} skin={skin} />
      {hover && !sel && !sighting && window.matchMedia('(hover: hover)').matches && <Tooltip h={hover} mode={mapMode} tier={tier} skin={skin} era={data.era} />}
      {sighting && <SightingCard info={sighting} onClose={() => showSighting(null, true)} />}
      {sel && <ProvincePanel key={data.year} data={data} ageb={sel} realm={realmById.get(sel.realm)!} skin={skin} onClose={() => setSelected(null)} />}
      <Credits manifest={data.manifest} />
      <Welcome skin={skin} />
    </div>
  )
}
