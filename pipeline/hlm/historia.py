"""Historia: population of the town in every census since 1930, and dated milestones (hitos).

Sources (both committed in pipeline/manual/, each row with its own source URL):
- poblacion_historica.csv: total (and men / women when published) of the localities that make up today's
  Juan José Ríos, as each census published them (Ejido Las Vacas, General Juan José Ríos, Estero Juan José Ríos).
  Imported verbatim from the owner's workbooks with `python -m hlm.historia --import <folder>`.
- hitos.csv: dated events, only with a cited source.

Rules:
- `NA` / empty cells are unknown (null), never 0.
- A census year whose rows do not add up (men + women ≠ total) is NOT shown: it is listed in `rejected` with the
  reason, so the UI says "sin datos" for it until the source file is corrected. Nobody guesses which cell is right.
- 2020 must equal the Censo 2020 locality totals the "Antes" view uses, or the run aborts.
"""
from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

from .common import MANUAL, Manifest, Provenance

POP_FILE = MANUAL / "poblacion_historica.csv"
HITOS_FILE = MANUAL / "hitos.csv"
COLS = ["anio", "municipio_padre", "lugar_hoy", "nombre_publicado", "hombres", "mujeres", "total", "fuente"]
# Today's place each published name belongs to: "jjr" = Juan José Ríos (cabecera), "estero" = El Estero.
# Ejido Las Vacas is the town's former name (the owner's files list it as such for 1930 and 1950).
PLACE_OF = [(r"vacas", "jjr"), (r"estero", "estero"), (r"juan\s*jos", "jjr")]
PLACE_NAME = {"jjr": "Juan José Ríos", "estero": "El Estero (Juan José Ríos)"}
# 2020 census localities in the "Antes" view (Guasave 0138 / Ahome 0136)
PLACE_LOC2020 = {"jjr": "0138", "estero": "0136"}


def _int(v):
    v = str(v if v is not None else "").strip()
    if v in ("", "NA", "N/A", "ND", "*", "None"):
        return None
    return int(float(v.replace(",", "")))


def _place(name: str) -> str:
    n = re.sub(r"\s+", " ", name.lower())
    n = n.replace("ju a n", "juan")
    for pat, p in PLACE_OF:
        if re.search(pat, n):
            return p
    raise ValueError(f"no sé a qué lugar de hoy corresponde «{name}»")


def import_workbooks(folder: Path) -> None:
    """Owner's workbooks (one per census year, sheet 1: municipio, nombre, hombres, mujeres, total; a 'Datos reales
    de' / 'Fuentes' row with the source URL) → pipeline/manual/poblacion_historica.csv, values copied as they are."""
    import openpyxl
    rows = []
    for f in sorted(folder.glob("*.xlsx")):
        if f.name.startswith("~$"):
            continue
        year = int(re.search(r"(1[89]\d\d|20\d\d)", f.stem).group(1))
        ws = openpyxl.load_workbook(f, data_only=True).worksheets[0]
        data, source = [], ""
        for r in ws.iter_rows(values_only=True):
            cells = [c for c in r]
            if not any(c is not None for c in cells):
                continue
            head = str(cells[0] or "").strip().lower()
            if head.startswith("municipio"):
                continue
            if head.startswith(("datos reales", "fuente")):
                source = str(cells[1] or "").strip()
                continue
            data.append(cells)
        if not source:
            raise ValueError(f"{f.name}: falta la fila de la fuente")
        for c in data:
            name = re.sub(r"\s+", " ", str(c[1]).strip())
            rows.append({"anio": year, "municipio_padre": str(c[0]).strip(), "lugar_hoy": _place(name),
                         "nombre_publicado": name, "hombres": c[2], "mujeres": c[3], "total": c[4], "fuente": source})
    with open(POP_FILE, "w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, COLS)
        w.writeheader()
        w.writerows(rows)
    print(f"  wrote {POP_FILE.name}: {len(rows)} rows, years {sorted({r['anio'] for r in rows})}")


def _source_label(url: str) -> tuple[str, str, str]:
    """(publisher, name, license) for a source URL."""
    if "inegi.org.mx" in url:
        return "INEGI", "Censo de Población (publicación del INEGI)", "Términos de Libre Uso de la Información del INEGI"
    if "eumed.net" in url:
        return "eumed.net (libro)", "Libro de historia regional (fuente secundaria)", "ver la fuente"
    return url.split("/")[2] if "//" in url else url, "Fuente citada", "ver la fuente"


def load_population(manifest: Manifest, census2020: dict | None = None) -> dict:
    """{'years': {year: {...}}, 'rejected': {year: reason}} from poblacion_historica.csv."""
    if not POP_FILE.exists():
        manifest.layer("historia_pop", "unavailable", [])
        return {"years": {}, "rejected": {}}
    with open(POP_FILE, encoding="utf-8") as fh:
        raw = list(csv.DictReader(fh))
    by_year: dict[int, list] = {}
    for r in raw:
        by_year.setdefault(int(r["anio"]), []).append(r)
    years, rejected, src_ids = {}, {}, []
    for y, rs in sorted(by_year.items()):
        rows, problems = [], []
        for r in rs:
            h, m, t = _int(r["hombres"]), _int(r["mujeres"]), _int(r["total"])
            if h is not None and m is not None and t is not None and h + m != t:
                problems.append(f"{r['nombre_publicado']} ({r['municipio_padre']}): {h:,} hombres + {m:,} mujeres "
                                f"= {h + m:,}, pero el total dice {t:,}")
            rows.append({"place": r["lugar_hoy"], "name": r["nombre_publicado"], "parent": r["municipio_padre"],
                         "men": h, "women": m, "total": t})
        src = rs[0]["fuente"]
        if problems:
            rejected[y] = {"reason": "; ".join(problems), "source": src}
            print(f"  ! población {y} no se muestra: {'; '.join(problems)}")
            continue
        pid = f"historia_pop_{y}"
        pub, name, lic = _source_label(src)
        manifest.add(Provenance(id=pid, name=f"{name} — {y}", url=src, license=lic, publisher=pub, vintage=str(y),
                                notes="Población por localidad tal como se publicó; capturada por el equipo del mapa."
                                      + (" Fuente secundaria." if "eumed" in src else "")))
        src_ids.append(pid)
        tot = [r["total"] for r in rows]
        years[y] = {"rows": rows, "total": sum(tot) if all(t is not None for t in tot) else None, "source": pid}
    if census2020 and 2020 in years:
        for r in years[2020]["rows"]:
            want = census2020.get(PLACE_LOC2020[r["place"]])
            if want is not None and r["total"] != want:
                raise SystemExit(f"población 2020 de {r['name']}: el archivo dice {r['total']}, el Censo 2020 dice {want}")
    manifest.layer("historia_pop", "ok" if years else "unavailable", src_ids)
    print(f"  población histórica: {len(years)} censos ({', '.join(map(str, years))})"
          + (f"; fuera por no cuadrar: {', '.join(map(str, rejected))}" if rejected else ""))
    return {"years": years, "rejected": rejected}


def load_hitos(manifest: Manifest) -> dict[int, list]:
    """{year: [{date, text, source}]} from hitos.csv (anio, fecha, texto, fuente). Rows without a source are dropped."""
    if not HITOS_FILE.exists():
        return {}
    out: dict[int, list] = {}
    with open(HITOS_FILE, encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if not (r.get("fuente") or "").strip() or not (r.get("texto") or "").strip():
                print(f"  ! hito sin fuente o sin texto, no se usa: {r}")
                continue
            out.setdefault(int(r["anio"]), []).append(
                {"date": (r.get("fecha") or "").strip() or None, "text": r["texto"].strip(), "source": r["fuente"].strip()})
    return out


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--import":
        import_workbooks(Path(sys.argv[2]))
    else:
        print("uso: python -m hlm.historia --import <carpeta con los .xlsx>")
