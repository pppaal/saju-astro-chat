#!/usr/bin/env python3
"""
Give a city row its own time zone where the coordinate lookup is wrong.

Why
---
`tz-lookup` answers from a coarse grid, so a city near a border can get the neighbour's zone:
Yuma (Arizona) got Los Angeles, Williston (North Dakota) got Denver, Gyodong (Korea) got Pyongyang,
Dili got the Indonesian zone. The birth instant, and with it the four pillars and the chart, is then
an hour or more off.

What it writes (all three from one decision, so they cannot drift)
------------------------------------------------------------------
  public/data/cities.min.json              `timezone` on the wrong rows only. Every other row stays
                                           as it was, so the file (read on the server only) hardly grows.
  src/lib/datetime/cityTimezones.ts        the same rows as coordinates per zone, for the code that only
                                           has latitude and longitude (saved profiles, API input).
  tests/fixtures/city-timezones.json       the expected zone of every row, for the test over all cities.

How a zone is decided
---------------------
  - GeoNames zone of the nearest place within 5 km (geonamescache), and the zone of the
    timezone-boundary-builder polygon the point is in (timezonefinder).
  - Both name the same clock: that is the city's zone.
  - No GeoNames place near: the polygon decides (open sea polygons `Etc/...` are ignored).
  - They disagree: tz-lookup stays, unless DECIDED below names the row with its reason.
  - Five rows had the point of another place (MOVED below); their point is corrected first.
  - A row is wrong only when its clock differs from tz-lookup's somewhere from 1900 to today.
    Two names for the same clock (Europe/Berlin, Europe/Busingen) are not touched.

Use
---
  pip install geonamescache timezonefinder     # no network use by this script itself
  python3 scripts/add-city-timezones.py [--dry-run]
  npx prettier --write public/data/cities.min.json src/lib/datetime/cityTimezones.ts

Run it last: build-cities-min.py, filter-cities-to-translated.py and augment-cities-population.py
rewrite the rows. Running it twice gives the same result. Compare clocks with a tz database built
with the `backzone` file (Debian and Ubuntu's tzdata package is), so that zones which the default
database merges before 1970 are still told apart.
"""

import argparse
import collections
import datetime as dt
import functools
import json
import math
import subprocess
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
CITIES = ROOT / "public" / "data" / "cities.min.json"
TABLE = ROOT / "src" / "lib" / "datetime" / "cityTimezones.ts"
FIXTURE = ROOT / "tests" / "fixtures" / "city-timezones.json"

MATCH_DEG = 0.05  # about 5 km
YEARS = (1900, 2027)

# (country, region, name): zone. GeoNames and the polygons disagree; decided by hand.
DECIDED = {
    # The point falls metres north of the line that splits the city; the capital keeps this zone.
    ("CY", "Nicosia (Lefkoşa)", "Nicosia"): "Asia/Nicosia",
    # A Palestinian city whose point touches the line; GeoNames is right.
    ("PS", "Tulkarm", "Tulkarm"): "Asia/Hebron",
    # Manuel Benavides municipality is in the Ojinaga zone (border strip), not in Chihuahua's.
    ("MX", "Chihuahua", "San Carlos"): "America/Ojinaga",
    # South Kurils keep Sakhalin time. Only the North Kurils are on Srednekolymsk time.
    ("RU", "Sakhalin", "Yuzhno-Kurilsk"): "Asia/Sakhalin",
}

# (country, region, name): (lat, lon). Rows whose point was another place, so no lookup could be right:
# Copenhagen (Denmark) had Copenhagen, New York; Río Grande and Salinas (Puerto Rico) had Texas's
# river and California's Salinas; Marshall (Alaska) had the wrong sign; Khulna lay in India.
MOVED = {
    ("DK", "Denmark", "Copenhagen"): (55.67594, 12.56553),
    ("PR", "Río Grande", "Río Grande"): (18.38023, -65.83127),
    ("PR", "Salinas", "Salinas"): (17.97747, -66.29795),
    ("US", "Alaska", "Marshall"): (61.878111, -162.085),
    ("BD", "Khulna", "Khulna"): (22.80979, 89.56439),
}


def tz_lookup(rows: list) -> list:
    js = (
        "const f=require('tz-lookup');const r=JSON.parse(require('fs').readFileSync(0,'utf8'));"
        "process.stdout.write(JSON.stringify(r.map(([a,b])=>f(a,b))))"
    )
    pts = json.dumps([[r["lat"], r["lon"]] for r in rows])
    out = subprocess.run(["node", "-e", js], input=pts, capture_output=True, text=True, cwd=ROOT, check=True)
    return json.loads(out.stdout)


INSTANTS = [
    dt.datetime(YEARS[0], 1, 1, 12, tzinfo=dt.timezone.utc) + dt.timedelta(days=5 * i)
    for i in range(int((YEARS[1] - YEARS[0]) * 365.25 / 5))
]


@functools.lru_cache(None)
def clock(zone: str) -> tuple:
    z = ZoneInfo(zone)
    return tuple(t.astimezone(z).utcoffset() for t in INSTANTS)


def same_clock(a: str, b: str) -> bool:
    return a == b or clock(a) == clock(b)


def geonames_zones(rows: list) -> list:
    import geonamescache

    grid = collections.defaultdict(list)
    for g in geonamescache.GeonamesCache(min_city_population=500).get_cities().values():
        grid[(g["countrycode"], round(g["latitude"]), round(g["longitude"]))].append(g)
    out = []
    for r in rows:
        best = None
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for g in grid.get((r["country"], round(r["lat"]) + i, round(r["lon"]) + j), ()):
                    d = math.hypot(
                        g["latitude"] - r["lat"],
                        (g["longitude"] - r["lon"]) * math.cos(math.radians(r["lat"])),
                    )
                    if d < MATCH_DEG and (best is None or d < best[0]):
                        best = (d, g["timezone"])
        out.append(best[1] if best else None)
    return out


def polygon_zones(rows: list) -> list:
    from timezonefinder import TimezoneFinder

    tf = TimezoneFinder()
    return [tf.timezone_at(lat=r["lat"], lng=r["lon"]) for r in rows]


def decide(row: dict, app: str, geo, poly) -> str:
    fixed = DECIDED.get((row["country"], row["region"], row["name"]))
    if fixed:
        return fixed
    if not poly or poly.startswith("Etc/"):
        poly = None
    if geo and poly:
        return geo if same_clock(geo, poly) else app
    return poly or app


def write_cities(rows: list) -> None:
    lines = [json.dumps(r, ensure_ascii=False, separators=(", ", ": ")) for r in rows]
    body = "[\n" + ",\n".join("  { " + line[1:-1] + " }" for line in lines) + "\n]\n"
    CITIES.write_text(body, encoding="utf-8")


def fixed4(x: float) -> str:
    """Same digits as JavaScript's x.toFixed(4) (exact ties away from zero)."""
    return str(Decimal(x).quantize(Decimal("0.0001"), ROUND_HALF_UP))


def key(r: dict) -> str:
    return f"{fixed4(r['lat'])},{fixed4(r['lon'])}"


def write_table(wrong: list) -> None:
    by_zone = collections.defaultdict(set)
    for r in wrong:
        by_zone[r["timezone"]].add(key(r))
    lines = [f"  '{z}':\n    '{' '.join(sorted(by_zone[z]))}'," for z in sorted(by_zone)]
    TABLE.write_text(
        "// Generated by scripts/add-city-timezones.py. Do not edit by hand.\n"
        "//\n"
        "// Cities whose coordinates tz-lookup puts in a neighbouring zone, as \"lat,lon\" (4 decimals) per\n"
        "// zone. The same rows carry `timezone` in public/data/cities.min.json; this copy is for code that\n"
        "// only has the coordinates. Used by timezoneFromCoordinates (./resolveTimezone).\n\n"
        "export const CITY_COORDINATES_BY_ZONE: Readonly<Record<string, string>> = {\n"
        + "\n".join(lines)
        + "\n}\n",
        encoding="utf-8",
    )


def write_fixture(zones: list) -> None:
    names = sorted(set(zones))
    at = {z: i for i, z in enumerate(names)}
    runs = []
    for z in zones:
        if runs and runs[-1][0] == at[z]:
            runs[-1][1] += 1
        else:
            runs.append([at[z], 1])
    text = " ".join(f"{i}*{n}" if n > 1 else str(i) for i, n in runs)
    FIXTURE.write_text(
        json.dumps(
            {
                "_about": "Expected zone of every row of public/data/cities.min.json, in row order, "
                "as zone index or index*count. Written by scripts/add-city-timezones.py.",
                "rows": len(zones),
                "zones": names,
                "runs": text,
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    rows = json.loads(CITIES.read_text(encoding="utf-8"))
    for r in rows:
        r.pop("timezone", None)
        r["lat"], r["lon"] = MOVED.get((r["country"], r["region"], r["name"]), (r["lat"], r["lon"]))
    app = tz_lookup(rows)
    want = [decide(r, *z) for r, z in zip(rows, zip(app, geonames_zones(rows), polygon_zones(rows)))]
    # Same clock under another name: keep the name the app has always used.
    want = [a if same_clock(a, w) else w for a, w in zip(app, want)]
    wrong = []
    for r, a, w in zip(rows, app, want):
        if a != w:
            r["timezone"] = w
            wrong.append(r)
    # Two rows can share a point. The table is keyed by the point, so they must agree.
    at_point: dict = {}
    for r, w in zip(rows, want):
        assert at_point.setdefault(key(r), w) == w, f"two zones for {key(r)} ({r['name']})"
    print(f"rows {len(rows)}; own zone {len(wrong)}; zones {len({r['timezone'] for r in wrong})}")
    if args.dry_run:
        for r in wrong:
            print(r["country"], r["region"], r["name"], r["timezone"], sep=" | ")
        return
    write_cities(rows)
    write_table(wrong)
    write_fixture(want)


if __name__ == "__main__":
    main()
