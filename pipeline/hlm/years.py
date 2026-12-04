"""Línea del tiempo: one folder of data per past year, from the first census on file to last year.

public/data/years/<Y>/
  zones.json   {cvegeo: {fields}} on today's (2025) zones — no geometry; the app merges it onto agebs.geojson
  stats.json   that year's city-wide numbers per mode (only the modes that really have data that year)
  work.json / water.json / heat.png   point layers and picture when that year has them
public/data/years/index.json  list of years with what each one has, the census population series and the hitos

Rules (AGENTS.md): only real, cited numbers; a mode without data for a year is simply absent (the app says
"sin datos de ese año"); nothing is interpolated between census years.
Past years are frozen: a year whose stats.json exists is not rebuilt unless it is named in --years.
2020 is the «Antes de ser Municipio» view (public/data/antes/) and the current year is the live data.
"""
from __future__ import annotations

import json
import statistics
from collections import defaultdict

from . import campo, green, heat, historia, water, wildlife, work
from .common import OUT, TODAY, Manifest, write_json

YEARS = OUT / "years"
ANTES_YEAR = 2020
FIRST_FALLBACK = 1930
PNG_FROM = 2021  # heat pictures only for recent years (keeps the repo small); older years have per-zone numbers
MODES = ("wildlife", "heat", "green", "work", "water", "campo")


def _q(values, n, nd):
    v = [x for x in values if x is not None]
    if len(v) < 2:
        return []
    out = []  # MapLibre "step" needs strictly ascending breaks: drop repeats (many zones with 1 sighting)
    for x in statistics.quantiles(v, n=n):
        x = round(x, nd)
        if not out or x > out[-1]:
            out.append(x)
    return out


def build_year(m: Manifest, agebs: list[dict], area, year: int, drought_all: list) -> dict:
    out = YEARS / str(year)
    out.mkdir(parents=True, exist_ok=True)
    for f in ("work.json", "water.json", "heat.png"):
        (out / f).unlink(missing_ok=True)
    copies = [dict(a) for a in agebs]  # module helpers may write fields onto these; today's agebs stay untouched
    fields: dict[str, dict] = defaultdict(dict)
    stats: dict = {"year": year}

    def take(mode, res):
        f, s = res
        if s:
            stats[mode] = s
            for k, v in f.items():
                fields[k].update(v)

    print(f"• año {year}")
    take("wildlife", wildlife.build_year(copies, year))
    take("heat", heat.build_year(m, copies, year, out, png=year >= PNG_FROM))
    w = heat.weather_year(m, year)
    if w:
        stats["weather"] = w
    take("green", green.build_year(m, copies, year))
    take("work", work.build_year(m, copies, area, year, out))
    take("water", water.build_year(m, copies, area, year, out, drought_all))
    siap = campo.siap_year(m, year)
    if siap:
        stats["campo"] = {"siap": siap}
    write_json(out / "zones.json", fields)
    write_json(out / "stats.json", stats, compact=False)
    return stats


def _summary(year: int, stats: dict, pop: dict, hitos: dict, current: int) -> dict:
    view = "hoy" if year == current else "antes" if year == ANTES_YEAR else "historia" if year < ANTES_YEAR else "municipio"
    modes = {k: ("ok" if stats.get(k) else "unavailable") for k in MODES}
    if stats.get("water") and not stats["water"].get("rights"):
        modes["water"] = "partial"  # only the drought monitor
    p = pop["years"].get(year)
    return {"year": year, "view": view, "modes": modes, "pop": p["total"] if p else None,
            "census": year in pop["years"], "rejected": year in pop["rejected"], "hitos": len(hitos.get(year, []))}


def build_years(m: Manifest, agebs: list[dict], area, rebuild: set[int] | None = None,
                census2020: dict | None = None) -> dict:
    """Build missing past years (and those in `rebuild`), then write years/index.json."""
    rebuild = rebuild or set()
    current = int(m.generated[:4]) if m.generated else int(TODAY[:4])
    print("• línea del tiempo")
    pop = historia.load_population(m, census2020)
    hitos = historia.load_hitos(m)
    first = min([*pop["years"], *pop["rejected"], *hitos] or [FIRST_FALLBACK])
    drought_all = None
    years = []
    for y in range(first, current + 1):
        if y in (ANTES_YEAR, current):
            years.append(_summary(y, {}, pop, hitos, current))
            continue
        f = YEARS / str(y) / "stats.json"
        if f.exists() and y not in rebuild:
            stats = json.loads(f.read_text(encoding="utf-8"))
        else:
            if drought_all is None:
                drought_all = water._drought_series(m)
            stats = build_year(m, agebs, area, y, drought_all)
        years.append(_summary(y, stats, pop, hitos, current))

    # one set of colour breaks for every past year, so the same colour means the same value whatever the year
    pooled = defaultdict(list)
    for y in years:
        z = YEARS / str(y["year"]) / "zones.json"
        if y["view"] in ("historia", "municipio") and z.exists():
            for v in json.loads(z.read_text(encoding="utf-8")).values():
                for k in ("w_n", "lst", "ndvi", "j_dens"):
                    if v.get(k) is not None:
                        pooled[k].append(v[k])
    breaks = {"w_n": _q([v for v in pooled["w_n"] if v], 6, 0), "lst": _q(pooled["lst"], 7, 1),
              "ndvi": _q(pooled["ndvi"], 6, 3), "j_dens": _q([v for v in pooled["j_dens"] if v], 6, 0)}
    pop_out = {"years": {str(k): v for k, v in pop["years"].items()},
               "rejected": {str(k): v for k, v in pop["rejected"].items()},
               "places": historia.PLACE_NAME, "loc2020": historia.PLACE_LOC2020}
    index = {"first": first, "current": current, "antes": ANTES_YEAR, "years": years, "breaks": breaks,
             "population": pop_out, "hitos": {str(k): v for k, v in hitos.items()}}
    write_json(YEARS / "index.json", index, compact=False)
    m.layer("timeline", "ok", ["historia_pop_" + str(y) for y in pop["years"]])
    return index
