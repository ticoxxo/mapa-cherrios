// Línea del tiempo: the map shows one year at a time.
//   current year → today's municipio with the data that keeps updating (default)
//   2021…last    → today's zones (2025) with that year's data (public/data/years/<Y>/)
//   2020         → "Antes de ser Municipio": the 2020 zones (Guasave / Ahome) with the 2020 census (public/data/antes/)
//   1930…2019    → historia: census population of the town (when there was a census) + whatever satellite /
//                  iNaturalist data exists for that year, on today's zones
// `?anio=1990` opens a year (old links `?era=antes` open 2020); the choice is saved per browser.
import { useState } from 'react'
import type { ModeId } from './modes'

/** Which zones and folder a year uses: 'antes' = 2020 zones, 'municipio' = today's zones. */
export type Era = 'municipio' | 'antes'
/** How a year is shown. */
export type View = 'hoy' | 'municipio' | 'antes' | 'historia'

export const ANTES_YEAR = 2020

/** Modes that have 2020 data on the 2020 zones (Campo: only the SIAP tables of Guasave and Ahome). */
export const ANTES_MODES: ModeId[] = ['realm', 'people', 'wealth', 'campo']

const KEY = 'jjr-anio'

/** null = the current year (the live data). */
export function readYear(): number | null {
  try {
    const p = new URLSearchParams(window.location.search)
    const q = Number(p.get('anio'))
    if (Number.isInteger(q) && q > 1800) return q
    if (p.get('era') === 'antes') return ANTES_YEAR
    const s = Number(localStorage.getItem(KEY))
    if (Number.isInteger(s) && s > 1800) return s
  } catch {
    /* private mode etc. */
  }
  return null
}

/** The chosen year, `null` meaning "the current year". The saved choice is checked against the years that exist
 *  once the index has loaded (App clamps it). */
export function useYear(): [number | null, (y: number | null) => void] {
  const [year, setState] = useState<number | null>(readYear)
  const set = (y: number | null) => {
    try {
      if (y == null) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, String(y))
      const u = new URL(window.location.href)
      u.searchParams.delete('era')
      if (y == null) u.searchParams.delete('anio')
      else u.searchParams.set('anio', String(y))
      history.replaceState(null, '', u)
    } catch {
      /* ignore */
    }
    setState(y)
  }
  return [year, set]
}

export const viewOf = (year: number, current: number): View =>
  year >= current ? 'hoy' : year === ANTES_YEAR ? 'antes' : year < ANTES_YEAR ? 'historia' : 'municipio'

export const eraOf = (v: View): Era => (v === 'antes' ? 'antes' : 'municipio')
