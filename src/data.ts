import { eraOf, viewOf, type Era, type View } from './era'

// Loads the static outputs of /pipeline. Every number shown in the UI comes from these files.

export type LayerStatus = 'ok' | 'unavailable' | 'not_built' | 'partial'

export interface Source {
  id: string
  name: string
  url: string
  license: string
  publisher: string
  vintage: string
  retrieved: string
  status: LayerStatus
  notes: string
  modeled: boolean
}

export interface Manifest {
  generated: string
  sources: Record<string, Source>
  layers: Record<string, { status: LayerStatus; sources: string[]; [k: string]: unknown }>
}

export interface WildStats {
  total: number
  excluded_unlicensed?: number
  obscured: number
  placed: number
  in_ageb: number
  species: number
  groups: Record<string, number>
  /** today only */
  week?: { from: string; to: string; new: number; groups: Record<string, number>; top: string[]; firsts: [string, string][] }
}

export interface GreenStats {
  window: [string, string]
  scenes_now: string[]
  scenes_ago?: string[]
  city_ndvi: number
  city_p_green: number
  city_ndvi_ago?: number | null
  city_p_tree?: number
  /** today only: cartoon trees drawn */
  n_trees?: number
  /** past years: 'Sentinel-2' or 'Landsat' */
  source?: string
}

export interface HeatStats {
  scenes: string[]
  n_scenes: number
  summers: number[]
  ageb_min: number
  ageb_max: number
  ageb_median: number
  hottest: { cvegeo: string; lst: number }[]
  /** past years: which Landsat satellites, e.g. ['landsat-5'] */
  platforms?: string[]
  image?: { file: string; bounds: [number, number, number, number]; range: [number, number] }
}

export interface Stats {
  /** which view these numbers belong to (see src/era.ts) */
  era?: 'municipio' | 'antes'
  /** "antes": municipio each 2020 census code belonged to, e.g. { "011": "Guasave" } */
  parent?: Record<string, string>
  municipio: { pop: number | null; homes: number | null }
  city: { name: string; pop: number | null; area_km2: number }
  localities: Record<string, { name: string; pop: number }>
  n_ageb: number
  n_ageb_without_census: number
  breaks: { dens: number[]; w_n?: number[]; lst?: number[]; ndvi?: number[]; j_dens?: number[]; p_tinaco?: number[] }
  work?: WorkStats | null
  water?: WaterStats | null
  green?: GreenStats | null
  wildlife?: WildStats | null
  heat?: HeatStats | null
  campo?: CampoStats | null
  weather?: { latest: { date: string; tmax: number }; week_max: { date: string; tmax: number }; series: { date: string; tmax: number }[] } | null
  ranges: Record<string, [number, number, number]>
}

/** Properties of one AGEB feature (see pipeline/hlm/run.py). null = not available. */
export interface Ageb {
  cvegeo: string
  loc: string
  /** "antes" view only: 2020 municipio code (011 Guasave, 001 Ahome) */
  mun?: string
  ageb: string
  realm: string
  color: string
  area_km2: number
  in_census: boolean
  pop: number | null
  fem: number | null
  mas: number | null
  a0_14: number | null
  a15_64: number | null
  a65: number | null
  school: number | null
  pea: number | null
  employed: number | null
  homes: number | null
  dwell: number | null
  empty: number | null
  occ: number | null
  dens: number | null
  p_young: number | null
  p_old: number | null
  p_inet: number | null
  p_car: number | null
  p_pc: number | null
  p_water: number | null
  p_drain: number | null
  p_tinaco?: number | null
  p_cister?: number | null
  p_nohealth: number | null
  p_empty: number | null
  p_employed: number | null
  imu_grade: number | null
  imu: number | null
  grs_grade: number | null
  w_n?: number | null
  w_sp?: number | null
  w_ave?: number | null
  w_rep?: number | null
  w_mam?: number | null
  w_ins?: number | null
  w_otr?: number | null
  w_top?: string | null
  lst?: number | null
  ndvi?: number | null
  p_green?: number | null
  ndvi_ago?: number | null
  p_tree?: number | null
  j_n?: number
  j_emp?: number
  j_dens?: number | null
  j_big?: number
  j_top?: string | null
  j_tienda?: number
  j_comida?: number
  j_taller?: number
  j_oficina?: number
  j_fabrica?: number
  j_escuela?: number
  a_n?: number
  a_vol?: number
  /** % of the barrio that ESA WorldCover 2021 sees as cropland (satellite, modelled) */
  c_crop?: number | null
}

/** INEGI DENUE summary for the municipio (see pipeline/hlm/work.py). */
export interface WorkStats {
  edition: string
  published: string
  total: number
  jobs_est: number
  groups: Record<string, number>
  sizes: number[]
  new_year?: { year: string; total: number; groups: Record<string, number> }
  n_big: number
  jobs_mid: number[]
}

/** Agua: CONAGUA REPDA water rights + SMN drought monitor (see pipeline/hlm/water.py). */
export interface WaterStats {
  rights: {
    snapshot: string // yyyy-mm of the REPDA release
    last_registration: string
    n: number
    n_wells: number
    n_intakes: number
    hm3: number
    uses: Record<string, number> // millions of m³ per year
    aquifers: [string, number, number][] // name, points, hm³
    top: [string, number][]
    particular_hm3: number
  } | null
  drought: {
    date: string
    level: number // 0 sin sequía, 1 D0 … 5 D4
    since: string
    worst_year: number | null
    worst_ever: [string, number]
    series: [string, number][]
  } | null
}

/** One municipio in the SIAP 'Cierre agrícola' (see pipeline/hlm/campo.py). Hectares, pesos. */
export interface SiapMun {
  name: string
  year: number
  totals: { sem: number; cos: number; sin: number; val: number; riego?: number; temporal?: number; oi?: number; pv?: number; per?: number }
  n_crops: number
  /** [crop, sown ha, harvested ha, lost ha, production, unit, value in pesos, % sown under irrigation] */
  crops: [string, number, number, number, number, string, number, number | null][]
  /** [year, sown ha, harvested ha, value in pesos] */
  series: [number, number, number, number][]
}
export interface SiapStats {
  years: number[]
  latest: number
  /** '020' Juan José Ríos (null while SIAP files it inside Guasave/Ahome), '011' Guasave, '001' Ahome */
  mun: Record<string, SiapMun | null>
}
/** Campo: INEGI USV Serie VII farmland + ESA WorldCover cropland + SIAP (see pipeline/hlm/campo.py). */
export interface CampoStats {
  usv?: { ha: number; kinds: Record<string, number>; n: number } | null
  cropland?: { ha: number; p_mun: number; year: number; image: { file: string; bounds: [number, number, number, number] } } | null
  siap?: SiapStats | null
}

/** One INEGI farmland polygon as drawn on the map. */
export interface Field {
  tipo: string
  desc: string
  ha: number
}

/** One well or surface intake from REPDA as drawn on the map. */
export interface Well {
  k: 0 | 1 // 0 pozo, 1 toma superficial
  u: import('./art/water').WaterUse
  v: number // m³ per year the title authorises
  aq: string | null
  h: string // holder; '' = private person (not named)
  y: string // year the title was registered
  d: 0 | 1 // inside the irrigation district
}

/** One business from DENUE as drawn on the map. */
export interface Biz {
  g: import('./art/work').WorkGroup
  s: number // size class index, -1 unknown
  n: string
  c: string // SCIAN code
  a: string // yyyy-mm it entered the directory
  act?: string
}

/** One iNaturalist sighting on the map (see pipeline/hlm/wildlife.py). */
export interface Sighting {
  i: number
  g: 'ave' | 'rep' | 'mam' | 'ins' | 'otr'
  n: string
  s: string
  d: string | null
  u: string | null
  l: string
  w: 0 | 1
}

export interface Realm {
  id: string
  name: string | null
  title: string
  name_basis: string
  color: string
  charge: string
  pop: number
  area_km2: number
  dens: number | null
  n_ageb: number
  label: [number, number]
  imu_grade_avg: number | null
}

export interface Chronicle {
  entries: { date: string; kind: string; title?: string; es: string; source?: string }[]
}

const BASE = import.meta.env.BASE_URL + 'data/'

async function getJSON<T>(name: string): Promise<T | null> {
  try {
    const r = await fetch(BASE + name)
    if (!r.ok) return null
    return (await r.json()) as T
  } catch {
    return null
  }
}

/** Línea del tiempo: what each year has (public/data/years/index.json, see pipeline/hlm/years.py). */
export interface YearSummary {
  year: number
  view: View
  /** per data mode: 'ok', 'partial' (Agua with only the drought monitor) or 'unavailable' */
  modes: Record<string, 'ok' | 'partial' | 'unavailable'>
  /** census population of the town that year (null: no census on file, or it did not add up) */
  pop: number | null
  census: boolean
  /** a census row exists but its numbers do not add up: shown as "sin datos" */
  rejected: boolean
  hitos: number
}
/** One locality in one census, exactly as published. null = not published. */
export interface PopRow {
  place: 'jjr' | 'estero'
  name: string
  parent: string
  men: number | null
  women: number | null
  total: number | null
}
export interface Hito { date: string | null; text: string; source: string }
export interface YearIndex {
  first: number
  current: number
  antes: number
  years: YearSummary[]
  /** colour breaks shared by every past year */
  breaks: { w_n?: number[]; lst?: number[]; ndvi?: number[]; j_dens?: number[] }
  population: {
    years: Record<string, { rows: PopRow[]; total: number | null; source: string }>
    rejected: Record<string, { reason: string; source: string }>
    places: Record<string, string>
    /** 2020 census locality of each place (to put the circles where the town is) */
    loc2020: Record<string, string>
  }
  hitos: Record<string, Hito[]>
}
/** NASA POWER summary of a past year. */
export interface YearWeather { hottest: { date: string; tmax: number }; days_40: number; n_days: number }
/** Agua of a past year: the drought reports of that year (the REPDA part has the usual shape). */
export interface DroughtYear { year: number; n: number; worst: number; n_drought: number; series: [string, number][] }

export interface CoreData {
  era: Era
  /** folder of this view's files: '' (municipio) or 'antes/' */
  dir: string
  manifest: Manifest
  stats: Stats
  realms: GeoJSON.FeatureCollection
  agebs: GeoJSON.FeatureCollection
  chronicle: Chronicle | null
  /** the year on screen */
  year: number
  view: View
  /** folder of that year's point files ('years/1990/'), '' for today */
  ydir: string
  index: YearIndex | null
  /** past years only: NASA POWER and drought summaries of that year */
  yearWeather?: YearWeather | null
  yearDrought?: DroughtYear | null
}

/** Fields that belong to the live data modes: past years replace all of them (absent = null, never 0). */
const YEAR_FIELD = /^(w_|j_|lst$|ndvi|p_green$|p_tree$|a_n$|a_vol$|c_crop$)/

export const loadIndex = () => getJSON<YearIndex>('years/index.json')

/** A year is offered only if something real is on file for it: today, 2020, a census that adds up, a cited hito,
 *  or at least one mode with that year's data. */
export const hasYearData = (y: YearSummary) =>
  y.view === 'hoy' || y.view === 'antes' || y.pop != null || y.hitos > 0 || Object.values(y.modes).some(s => s !== 'unavailable')

/** The years the picker offers, oldest first. */
export const dataYears = (index: YearIndex | null) => (index?.years ?? []).filter(hasYearData)

/** The closest year with data (ties go to the earlier year); null when the index is missing. */
export function nearestDataYear(index: YearIndex | null, year: number): number | null {
  let best: number | null = null
  for (const s of dataYears(index)) if (best == null || Math.abs(s.year - year) < Math.abs(best - year)) best = s.year
  return best
}

/** The manifest and La Gaceta are shared; zones, territorios and numbers come from the view's folder.
 *  A past year (other than 2020) uses today's zones with that year's numbers merged in. */
export async function loadCore(wanted: number | null, index: YearIndex | null): Promise<CoreData> {
  const manifest = await getJSON<Manifest>('manifest.json')
  if (!manifest) throw new Error('core data missing — run the pipeline')
  const current = index?.current ?? new Date(manifest.generated).getFullYear()
  const first = index?.first ?? 2020
  // out of range → today; a year with nothing on file (an old link to 1951) → the closest year that has data
  const inRange = wanted == null || wanted > current || wanted < first ? current : wanted
  const year = inRange === current || !index ? inRange : (nearestDataYear(index, inRange) ?? current)
  const view = viewOf(year, current)
  const era = eraOf(view)
  const dir = era === 'antes' ? 'antes/' : ''
  const past = view === 'municipio' || view === 'historia'
  const ydir = past ? `years/${year}/` : ''
  const [stats, realms, agebs, chronicle, ystats, zones] = await Promise.all([
    getJSON<Stats>(dir + 'stats.json'),
    getJSON<GeoJSON.FeatureCollection>(dir + 'realms.geojson'),
    getJSON<GeoJSON.FeatureCollection>(dir + 'agebs.geojson'),
    getJSON<Chronicle>('chronicle.json'),
    past ? getJSON<Partial<Stats> & { weather?: YearWeather; water?: { rights: WaterStats['rights']; drought: DroughtYear | null } }>(ydir + 'stats.json') : null,
    past ? getJSON<Record<string, Record<string, unknown>>>(ydir + 'zones.json') : null,
  ])
  if (!stats || !realms || !agebs) throw new Error('core data missing — run the pipeline')
  if (!past) return { era, dir, manifest, stats, realms, agebs, chronicle, year, view, ydir, index }

  const ys = ystats ?? {}
  const z = zones ?? {}
  const merged: GeoJSON.FeatureCollection = {
    ...agebs,
    features: agebs.features.map(f => {
      const p = { ...(f.properties as Record<string, unknown>) }
      for (const k of Object.keys(p)) if (YEAR_FIELD.test(k)) p[k] = null
      Object.assign(p, z[p.cvegeo as string] ?? {})
      return { ...f, properties: p }
    }),
  }
  const yStats: Stats = {
    ...stats,
    breaks: { ...stats.breaks, ...(index?.breaks ?? {}) },
    wildlife: (ys.wildlife as WildStats | undefined) ?? null,
    heat: ys.heat ?? null,
    green: (ys.green as GreenStats | undefined) ?? null,
    work: ys.work ?? null,
    water: ys.water?.rights ? { rights: ys.water.rights, drought: null } : null,
    campo: ys.campo ?? null,
    weather: null,
  }
  return {
    era, dir, manifest, stats: yStats, realms, agebs: merged, chronicle, year, view, ydir, index,
    yearWeather: ys.weather ?? null, yearDrought: ys.water?.drought ?? null,
  }
}

export const dataUrl = (name: string) => new URL(BASE + name, window.location.href).toString()
