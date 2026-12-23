#!/usr/bin/env python3
"""
public/data/cities.min.json 에 인구(pop)를 붙이고, 빠진 미국 도시를 채운다.

왜 (사이트 점검 FX-05)
---------------------
도시 자동완성이 이름순이라 'Los Angeles' → 멕시코 두랑고 마을, 'Houston' → 캐나다가 맨 위에
떴다. 게다가 build-cities-min.py 가 (나라, 이름)으로 중복을 지워 미국 동명 도시 중 알파벳상 첫
주만 남았다 — Houston → Alaska, Portland → Connecticut, Paris → Arkansas. 'New York'·워싱턴 DC
는 아예 없었다. 검색 엔진(src/lib/cities/searchEngine.ts)이 큰 도시 · 보는 사람 나라를 먼저
올리려면 인구가 필요하다.

하는 일
-------
1. Natural Earth 의 미국 도시 중 빠진 것을 넣는다(New York · Washington 등). dr5hn 에 같은
   주 · 같은 이름(St./Saint, Ft./Fort 변형 포함)이 있으면 그 철자 · 좌표를 쓴다.
2. 미국 동명 도시 복원 — 데이터에 있는 미국 도시 이름이면 dr5hn 의 다른 주 행도 넣는다
   (예: Paris, Texas · Portland, Oregon · Houston, Texas). (이름, 주) 단위로 중복 제거.
3. 모든 행에 Natural Earth 인구를 붙인다 — 같은 나라 · 같은 이름(악센트 · 약어 무시) 중
   가장 가까운 점이 60km 안이면. 없으면 pop 을 싣지 않는다(엔진은 0 으로 본다).

데이터 출처 (내려받은 파일을 인자로 넘긴다 — 이 스크립트는 네트워크를 쓰지 않는다)
-----------------------------------------------------------------------------
  --ne     city-timezones 의 data/cityMap.json (Natural Earth populated places, 공개 도메인;
           https://raw.githubusercontent.com/kevinroberts/city-timezones/master/data/cityMap.json)
  --dr5hn  dr5hn countries+states+cities.json (build-cities-min.py 와 같은 출처, ODbL;
           https://raw.githubusercontent.com/dr5hn/countries-states-cities-database/master/json/countries+states+cities.json)

사용
----
  python3 -I scripts/augment-cities-population.py --ne cityMap.json --dr5hn csc.json [--dry-run]
  npx prettier --write public/data/cities.min.json   # 긴 줄(인구가 붙은 행)을 저장소 스타일로

여러 번 돌려도 같은 결과(이미 있는 행은 다시 넣지 않고, pop 은 다시 계산한다).
build-cities-min.py · filter-cities-to-translated.py 로 데이터를 다시 만들면 그 뒤에 이것을 다시 돌린다
(그 둘은 pop 을 모르고, 한국어 이름 없는 도시를 지운다). 그 뒤에 add-city-timezones.py 도 돌린다
(행이 늘거나 바뀌면 그 도시의 시간대를 다시 확인해야 한다).
"""

import argparse
import json
import math
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CITIES_PATH = ROOT / "public" / "data" / "cities.min.json"

# 같은 도시로 볼 최대 거리(km) — 도심 좌표 차이(NE 는 도심, dr5hn 은 행정 중심)를 흡수한다.
MATCH_KM = 60.0


def fold(s: str) -> str:
    nfkd = unicodedata.normalize("NFKD", s)
    return "".join(c for c in nfkd if not unicodedata.combining(c)).lower().strip()


_ABBR = [
    (re.compile(r"^st\.?\s+"), "saint "),
    (re.compile(r"^ste\.?\s+"), "sainte "),
    (re.compile(r"^ft\.?\s+"), "fort "),
    (re.compile(r"^mt\.?\s+"), "mount "),
]


def name_key(name: str) -> str:
    """'St. Paul' == 'Saint Paul', 'São Paulo' == 'Sao Paulo', 'Ft. Worth' == 'Fort Worth'."""
    f = fold(name)
    for rx, rep in _ABBR:
        f = rx.sub(rep, f)
    f = re.sub(r"[^a-z0-9]+", " ", f)
    return re.sub(r"\s+", " ", f).strip()


def km(a_lat: float, a_lon: float, b_lat: float, b_lon: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp = p2 - p1
    dl = math.radians(b_lon - a_lon)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def clean_ne_name(name: str) -> str:
    # 'Washington, D.C.' — 저장 형식("이름, 나라")이 쉼표로 갈라지므로 이름에 쉼표를 두지 않는다.
    return re.sub(r",\s*D\.?C\.?$", "", name).strip()


def us_dr5hn(csc: list) -> list:
    out = []
    for c in csc:
        if c.get("iso2") != "US":
            continue
        for st in c.get("states", []):
            region = st.get("name")
            for city in st.get("cities", []):
                try:
                    la, lo = float(city["latitude"]), float(city["longitude"])
                except (KeyError, TypeError, ValueError):
                    continue
                if city.get("name") and region:
                    out.append(
                        {"name": city["name"], "country": "US", "lat": la, "lon": lo, "region": region}
                    )
    return out


def row(name: str, country: str, lat: float, lon: float, region: str) -> dict:
    return {
        "name": name,
        "country": country,
        "lat": round(float(lat), 5),
        "lon": round(float(lon), 5),
        "region": region,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ne", required=True)
    ap.add_argument("--dr5hn", required=True)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    cities = json.loads(CITIES_PATH.read_text(encoding="utf-8").lstrip("\ufeff"))
    for c in cities:
        c.pop("pop", None)
    ne = json.loads(Path(args.ne).read_text(encoding="utf-8"))
    dr = us_dr5hn(json.loads(Path(args.dr5hn).read_text(encoding="utf-8")))

    us_seen = {(name_key(c["name"]), fold(c["region"])) for c in cities if c["country"] == "US"}
    us_names = {c["name"] for c in cities if c["country"] == "US"}
    added: list = []

    # 1) Natural Earth 의 빠진 미국 도시.
    dr_by_key: dict = {}
    for d in dr:
        dr_by_key.setdefault((name_key(d["name"]), fold(d["region"])), []).append(d)
    for r in ne:
        if r.get("iso2") != "US" or not r.get("province"):
            continue
        name = clean_ne_name(r["city"])
        k = (name_key(name), fold(r["province"]))
        if k in us_seen:
            continue
        near = [
            d
            for d in dr_by_key.get(k, [])
            if km(d["lat"], d["lon"], r["lat"], r["lng"]) <= MATCH_KM
        ]
        if near:
            d = min(near, key=lambda d: km(d["lat"], d["lon"], r["lat"], r["lng"]))
            added.append(row(d["name"], "US", d["lat"], d["lon"], d["region"]))
        else:
            added.append(row(name, "US", r["lat"], r["lng"], r["province"]))
        us_seen.add(k)
    ne_added = len(added)
    us_names |= {c["name"] for c in added}

    # 2) 미국 동명 도시 복원 — 1)에서 넣은 이름까지(다시 돌려도 더 늘지 않게).
    for d in dr:
        if d["name"] not in us_names:
            continue
        k = (name_key(d["name"]), fold(d["region"]))
        if k in us_seen:
            continue
        us_seen.add(k)
        added.append(row(d["name"], "US", d["lat"], d["lon"], d["region"]))
    restored = len(added) - ne_added

    added.sort(key=lambda c: (c["country"], fold(c["name"]), fold(c["region"])))
    rows = cities + added

    # 3) 인구.
    ne_by: dict = {}
    for r in ne:
        if r.get("iso2") and r.get("pop"):
            ne_by.setdefault((r["iso2"], name_key(clean_ne_name(r["city"]))), []).append(r)
    with_pop = 0
    for c in rows:
        cands = ne_by.get((c["country"], name_key(c["name"])), [])
        best = None
        best_km = MATCH_KM
        for r in cands:
            dkm = km(c["lat"], c["lon"], r["lat"], r["lng"])
            if dkm <= best_km:
                best, best_km = r, dkm
        if best is not None:
            c["pop"] = int(round(best["pop"]))
            with_pop += 1

    print(
        f"rows {len(cities)} -> {len(rows)} (US homonyms +{restored}, NE US +{ne_added}); "
        f"with pop {with_pop}"
    )
    if args.dry_run:
        return
    lines = [json.dumps(c, ensure_ascii=False, separators=(", ", ": ")) for c in rows]
    body = "[\n" + ",\n".join("  " + l.replace("{", "{ ", 1)[:-1] + " }" for l in lines) + "\n]\n"
    CITIES_PATH.write_text(body, encoding="utf-8")
    print(f"wrote {CITIES_PATH}")


if __name__ == "__main__":
    main()
