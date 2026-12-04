"""Chamba: INEGI DENUE (Directorio Estadístico Nacional de Unidades Económicas), state file (ENT),
filtered to the municipio (CVE_ENT + CVE_MUN in common.py).

Rules:
- DENUE gives each business's size only as a range of people employed (PER_OCU). The number
  of jobs per AGEB is therefore an ESTIMATE (range midpoints, `JOBS_MID`) and is labelled so.
- Businesses are assigned to an AGEB by DENUE's own CVE_LOC + CVE_AGEB keys, not by geometry.
- Groups follow the first two digits of the SCIAN activity code (`GROUP_OF`).
- No phone numbers, e-mails or web sites are copied into the app.
"""
from __future__ import annotations

import csv
import io
import re
import zipfile
from collections import Counter, defaultdict

from .common import ENT, MUN, OUT, Manifest, Provenance, SourceUnavailable, fetch, write_json

URL = f"https://www.inegi.org.mx/contenidos/masiva/denue/denue_{ENT}_csv.zip"
ZIP_NAME = f"denue_{ENT}_csv.zip"

SIZES = ["0 a 5", "6 a 10", "11 a 30", "31 a 50", "51 a 100", "101 a 250", "251 y m"]
JOBS_MID = [3, 8, 20, 40, 75, 175, 300]  # 251+ is open-ended: a deliberately low guess
GROUPS = ["tienda", "comida", "taller", "oficina", "fabrica", "escuela"]
GROUP_OF = {"43": "tienda", "46": "tienda", "72": "comida", "81": "taller",
            **{k: "oficina" for k in ("51", "52", "53", "54", "55", "56", "93")},
            **{k: "fabrica" for k in ("11", "21", "22", "23", "31", "32", "33", "48", "49")},
            **{k: "escuela" for k in ("61", "62", "71")}}

_SMALL = {"de", "del", "la", "las", "el", "los", "y", "e", "en", "a", "para", "con", "sa", "cv"}


def _title(s: str) -> str:
    s = re.sub(r"\s+", " ", s.strip())
    words = []
    for i, w in enumerate(s.lower().split(" ")):
        words.append(w if (i and w in _SMALL) else w[:1].upper() + w[1:])
    return " ".join(words)


def _size(per_ocu: str) -> int | None:
    for i, p in enumerate(SIZES):
        if per_ocu.startswith(p):
            return i
    return None


def _edition(z: zipfile.ZipFile) -> tuple[str, str]:
    meta = z.read("metadatos/metadatos_denue.txt").decode("utf-8", "replace")
    title = re.search(r"DENUE\)\s*(\d{2})_(\d{4})", meta)
    mod = re.search(r"Modified:\s*(\S+)", meta)
    ed = f"{title.group(2)}-{title.group(1)}" if title else "?"
    return ed, (mod.group(1) if mod else "?")


def build_work(manifest: Manifest, agebs: list[dict]) -> dict:
    try:
        path = fetch(URL, ZIP_NAME, max_age_days=6, timeout=600)
    except SourceUnavailable as e:
        print(f"  ! DENUE unavailable: {e}")
        manifest.add(Provenance(id="inegi_denue", name="DENUE (directorio de negocios)", url=URL,
                                license="Términos de Libre Uso de la Información del INEGI", publisher="INEGI",
                                vintage="?", status="unavailable", notes=str(e)))
        manifest.layer("work", "unavailable", ["inegi_denue"])
        return {}

    z = zipfile.ZipFile(path)
    edition, modified = _edition(z)
    csv_name = next(n for n in z.namelist() if n.startswith("conjunto_de_datos/") and n.endswith(".csv"))
    rows = csv.DictReader(io.TextIOWrapper(z.open(csv_name), encoding="latin-1", newline=""))

    by_key = {a["cvegeo"]: a for a in agebs}
    acc: dict[str, dict] = defaultdict(lambda: {"n": 0, "emp": 0, "big": 0, "g": Counter(), "top": None})
    feats, acts = [], {}
    total, groups, sizes, unplaced, new_year = 0, Counter(), Counter(), 0, Counter()
    year = modified[:4]
    biggest = []
    for r in rows:
        if r["CVE_ENT"] != ENT or r["CVE_MUN"] != MUN:
            continue
        s = _size(r["PER_OCU"])
        g = GROUP_OF.get(r["CODIGO_ACT"][:2], "taller")
        try:
            lat, lon = float(r["LATITUD"]), float(r["LONGITUD"])
        except ValueError:
            lat = lon = None
        total += 1
        groups[g] += 1
        if s is not None:
            sizes[s] += 1
        alta = (r["FECHA_ALTA"] or "").strip()
        if alta.startswith(year):
            new_year[g] += 1
        name = _title(r["NOM_ESTAB"]) or "Sin nombre"
        code = r["CODIGO_ACT"].strip()
        acts.setdefault(code, r["NOMBRE_ACT"].strip())
        if s is not None and s >= 6:
            biggest.append(name)

        key = ENT + MUN + r["CVE_LOC"].strip().zfill(4) + r["CVE_AGEB"].strip().upper().zfill(4)
        if key in by_key:
            a = acc[key]
            a["n"] += 1
            a["g"][g] += 1
            if s is not None:
                a["emp"] += JOBS_MID[s]
                if s >= 5:
                    a["big"] += 1
                if a["top"] is None or s > a["top"][0]:
                    a["top"] = (s, name)
        else:
            unplaced += 1
        if lat is not None:  # compact rows: [lon, lat, group index, size index or -1, name, SCIAN code, alta]
            feats.append([round(lon, 5), round(lat, 5), GROUPS.index(g), -1 if s is None else s, name, code, alta])

    if not total:
        manifest.layer("work", "unavailable", ["inegi_denue"])
        return {}

    # big employers first so they win symbol collisions on the map
    feats.sort(key=lambda f: -f[3])
    write_json(OUT / "work.json", {"groups": GROUPS, "cols": ["lon", "lat", "g", "s", "n", "c", "a"], "rows": feats,
                                   "acts": acts})

    for a in agebs:
        v = acc.get(a["cvegeo"])
        if not v:
            a.update(j_n=0, j_emp=0, j_dens=0, j_big=0, j_top=None, **{f"j_{g}": 0 for g in GROUPS})
            continue
        a.update(j_n=v["n"], j_emp=v["emp"], j_dens=round(v["emp"] / a["area_km2"]) if a["area_km2"] else None,
                 j_big=v["big"], j_top=v["top"][1] if v["top"] and v["top"][0] >= 3 else None,
                 **{f"j_{g}": v["g"][g] for g in GROUPS})

    manifest.add(Provenance(
        id="inegi_denue", name="DENUE (directorio de negocios)", url=URL,
        license="Términos de Libre Uso de la Información del INEGI", publisher="INEGI",
        vintage=f"edición {edition} (publicada {modified})",
        notes=f"{total} establecimientos en el municipio 030; {unplaced} sin AGEB urbana. "
              "Empleos por AGEB estimados con el punto medio del rango PER_OCU (251+ = 300)."))
    manifest.layer("work", "ok", ["inegi_denue", "inegi_mg_ageb"], modeled_fields=["j_emp", "j_dens"])
    est_jobs = sum(JOBS_MID[s] * n for s, n in sizes.items())
    print(f"  {total} businesses, ~{est_jobs} jobs (estimate), {unplaced} outside urban AGEBs, edition {edition}")
    return {"edition": edition, "published": modified, "total": total, "jobs_est": est_jobs,
            "groups": dict(groups), "sizes": [sizes[i] for i in range(len(SIZES))],
            "new_year": {"year": year, "total": sum(new_year.values()), "groups": dict(new_year)},
            "n_big": len(biggest), "jobs_mid": JOBS_MID}


# ---------------------------------------------------------------- timeline (past years)
HIST_URL = "https://www.inegi.org.mx/contenidos/masiva/denue/{y}_{m:02d}/denue_{ent}_{m:02d}{yy:02d}_csv.zip"


def _exists(url: str) -> bool:
    import urllib.request
    from .common import UA
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Range": "bytes=0-3"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read(4)[:2] == b"PK"  # a zip, not an HTML error page
    except Exception:  # noqa: BLE001
        return False


def _edition_of_year(year: int) -> tuple[str, str] | None:
    """(url, 'YYYY-MM') of the last DENUE edition INEGI published in `year`, probing its archive months."""
    import json
    from .common import CACHE
    cache = CACHE / "denue_editions.json"
    known = json.loads(cache.read_text(encoding="utf-8")) if cache.exists() else {}
    if str(year) in known:
        return tuple(known[str(year)]) if known[str(year)] else None
    found = None
    for m in range(12, 0, -1):
        url = HIST_URL.format(y=year, m=m, ent=ENT, yy=year % 100)
        if _exists(url):
            found = (url, f"{year}-{m:02d}")
            break
    known[str(year)] = list(found) if found else None
    CACHE.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(known), encoding="utf-8")
    return found


def build_year(manifest: Manifest, agebs: list[dict], area, year: int, out_dir) -> tuple[dict, dict]:
    """Timeline: businesses in the last DENUE edition of `year`. Editions before 2021 file the town under Guasave /
    Ahome, so businesses are kept by the 2025 municipio outline and placed in zones by their coordinates."""
    from shapely import STRtree
    from shapely.geometry import Point
    from shapely.prepared import prep
    ed = _edition_of_year(year)
    if not ed:
        return {}, {}
    url, edition = ed
    try:
        z = zipfile.ZipFile(fetch(url, f"denue_{ENT}_{edition}_csv.zip", max_age_days=3650, timeout=900))
        csv_name = next(n for n in z.namelist() if n.lower().endswith(".csv") and "denue" in n.lower()
                        and "diccionario" not in n.lower())
    except (SourceUnavailable, StopIteration, zipfile.BadZipFile) as e:
        print(f"  ! DENUE {edition}: {e}")
        return {}, {}
    rows = csv.DictReader(io.TextIOWrapper(z.open(csv_name), encoding="latin-1", newline=""))
    inside = prep(area)
    tree = STRtree([a["geom"] for a in agebs])
    acc: dict[str, dict] = defaultdict(lambda: {"n": 0, "emp": 0, "big": 0, "g": Counter(), "top": None})
    feats, acts, groups, sizes, total = [], {}, Counter(), Counter(), 0
    for raw in rows:
        r = {(k or "").strip().upper(): (v or "") for k, v in raw.items()}
        if r.get("CVE_ENT", ENT).strip().zfill(2) != ENT:
            continue
        try:
            lat, lon = float(r["LATITUD"]), float(r["LONGITUD"])
        except (KeyError, ValueError):
            continue  # without coordinates it cannot be told whether it is inside today's municipio
        if not inside.contains(Point(lon, lat)):
            continue
        s = _size(r.get("PER_OCU", ""))
        code = r.get("CODIGO_ACT", "").strip()
        g = GROUP_OF.get(code[:2], "taller")
        total += 1
        groups[g] += 1
        if s is not None:
            sizes[s] += 1
        name = _title(r.get("NOM_ESTAB", "")) or "Sin nombre"
        acts.setdefault(code, r.get("NOMBRE_ACT", "").strip())
        hits = tree.query(Point(lon, lat), predicate="intersects")
        if len(hits):
            a = acc[agebs[int(hits[0])]["cvegeo"]]
            a["n"] += 1
            a["g"][g] += 1
            if s is not None:
                a["emp"] += JOBS_MID[s]
                a["big"] += s >= 5
                if a["top"] is None or s > a["top"][0]:
                    a["top"] = (s, name)
        feats.append([round(lon, 5), round(lat, 5), GROUPS.index(g), -1 if s is None else s, name, code,
                      (r.get("FECHA_ALTA") or "").strip()])
    if not total:
        return {}, {}
    feats.sort(key=lambda f: -f[3])
    write_json(out_dir / "work.json", {"groups": GROUPS, "cols": ["lon", "lat", "g", "s", "n", "c", "a"], "rows": feats,
                                       "acts": acts})
    fields = {}
    for a in agebs:
        v = acc.get(a["cvegeo"])
        if not v:
            fields[a["cvegeo"]] = dict(j_n=0, j_emp=0, j_dens=0, j_big=0, j_top=None, **{f"j_{g}": 0 for g in GROUPS})
            continue
        fields[a["cvegeo"]] = dict(j_n=v["n"], j_emp=v["emp"], j_dens=round(v["emp"] / a["area_km2"]) if a["area_km2"] else None,
                                   j_big=v["big"], j_top=v["top"][1] if v["top"] and v["top"][0] >= 3 else None,
                                   **{f"j_{g}": v["g"][g] for g in GROUPS})
    manifest.add(Provenance(
        id=f"inegi_denue_{year}", name=f"DENUE (directorio de negocios), edición {edition}", url=url,
        license="Términos de Libre Uso de la Información del INEGI", publisher="INEGI", vintage=f"edición {edition}",
        notes=f"{total} establecimientos dentro del contorno actual del municipio (Marco Geoestadístico 2025). "
              "Empleos estimados con el punto medio del rango PER_OCU."))
    print(f"  DENUE {edition}: {total} businesses inside today's municipio")
    return fields, {"edition": edition, "published": edition, "total": total,
                    "jobs_est": sum(JOBS_MID[s] * n for s, n in sizes.items()), "groups": dict(groups),
                    "sizes": [sizes[i] for i in range(len(SIZES))], "n_big": sizes[6],
                    "jobs_mid": JOBS_MID}
