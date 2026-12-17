/**
 * 도시 자동완성 순위(사이트 점검 FX-05) — 실데이터(public/data/cities.min.json).
 *
 * 예전(이름순): 'Los Angeles' → 멕시코 두랑고 마을이 1위(캘리포니아 3위), 'Houston' → 캐나다,
 * 'Portland' → 호주, 'Springfield' → 호주 퀸즐랜드. 첫 줄을 누르면 출생 시간대가 조용히 틀어졌다.
 * 이제: 정확한 이름 · 큰 도시 · 보는 사람 나라(영어 사이트 기본 미국)가 먼저, 다른 나라도 검색된다.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { CitySearchIndex, type City, type CityResult } from '@/lib/cities/searchEngine'

let engine: CitySearchIndex
let cities: City[]

beforeAll(() => {
  const raw = fs.readFileSync(path.join(process.cwd(), 'public', 'data', 'cities.min.json'), 'utf8')
  cities = JSON.parse(raw.replace(/^\uFEFF/, '')) as City[]
  engine = new CitySearchIndex(cities)
}, 120_000)

const US = { homeCountry: 'US' }
const top = (q: string, opts = US, limit = 8): CityResult[] => engine.search(q, limit, null, opts)
const label = (c: CityResult) => `${c.name}|${c.region}|${c.country}`

describe('미국 방문자(기본) — 큰 미국 도시가 먼저', () => {
  it.each([
    ['Los Angeles', 'Los Angeles|California|US'],
    ['los angeles', 'Los Angeles|California|US'],
    ['Houston', 'Houston|Texas|US'],
    ['Portland', 'Portland|Oregon|US'],
    ['Springfield', 'Springfield|Massachusetts|US'],
    ['New York', 'New York|New York|US'],
    ['Chicago', 'Chicago|Illinois|US'],
    ['Washington', 'Washington|District of Columbia|US'],
    ['San Jose', 'San Jose|California|US'],
  ])('%s → %s', (q, want) => {
    expect(label(top(q)[0])).toBe(want)
  })

  it('Portland: 오리건 다음 메인, 호주는 아래로(하지만 남아 있다)', () => {
    const r = top('Portland', US, 20).map(label)
    expect(r[1]).toBe('Portland|Maine|US')
    expect(r.some((x) => x.endsWith('|AU'))).toBe(true)
    expect(r.findIndex((x) => x.endsWith('|AU'))).toBeGreaterThan(1)
  })

  it('Los Angeles: 멕시코 · 필리핀 마을도 아래에 남는다', () => {
    const r = top('Los Angeles').map(label)
    expect(r).toContain('Los Angeles|Durango|MX')
    expect(r.indexOf('Los Angeles|Durango|MX')).toBeGreaterThan(0)
  })

  it('입력 중 앞글자만으로도 큰 도시가 먼저 ("hous", "los a", "new y")', () => {
    expect(label(top('hous')[0])).toBe('Houston|Texas|US')
    expect(label(top('los a')[0])).toBe('Los Angeles|California|US')
    expect(label(top('new y')[0])).toBe('New York|New York|US')
  })
})

describe('다른 나라 도시 — 그대로 찾을 수 있다', () => {
  it('Paris → 프랑스가 1위(미국 방문자여도), 텍사스 Paris 도 목록에', () => {
    const r = top('Paris', US, 20).map(label)
    expect(r[0]).toBe('Paris|Paris|FR')
    expect(r).toContain('Paris|Texas|US')
  })

  it('Paris, TX · Paris TX · Paris, Texas → 텍사스가 1위', () => {
    for (const q of ['Paris, TX', 'paris tx', 'Paris, Texas', 'paris texas', 'Paris, TX, USA']) {
      expect(label(top(q)[0]), q).toBe('Paris|Texas|US')
    }
  })

  it('Paris, France · Paris, FR → 프랑스', () => {
    expect(label(top('Paris, France')[0])).toBe('Paris|Paris|FR')
    expect(label(top('paris, fr')[0])).toBe('Paris|Paris|FR')
  })

  it('London → 영국, 그다음 캐나다 온타리오 · 미국 켄터키', () => {
    const r = top('London', US, 20).map(label)
    expect(r[0]).toBe('London|Westminster|GB')
    expect(r).toContain('London|Ontario|CA')
    expect(r).toContain('London|Kentucky|US')
  })

  it('Seoul → 서울(미국 방문자여도)', () => {
    expect(label(top('Seoul')[0])).toBe('Seoul|Seoul|KR')
    expect(label(top('서울')[0])).toBe('Seoul|Seoul|KR')
  })

  it('저장된 표시 문자열("Los Angeles, United States")을 다시 쳐도 같은 도시', () => {
    expect(label(top('Los Angeles, United States')[0])).toBe('Los Angeles|California|US')
    expect(label(top('Los Angeles, California, United States')[0])).toBe(
      'Los Angeles|California|US'
    )
  })
})

describe('보는 사람 나라가 바뀌면', () => {
  it('한국 방문자: Portland 는 여전히 큰 도시순(오리건), 미국 가산 없음', () => {
    const r = top('Portland', { homeCountry: 'KR' }).map(label)
    expect(r[0]).toBe('Portland|Oregon|US')
  })

  it('영국 방문자: Birmingham → 영국', () => {
    expect(top('Birmingham', { homeCountry: 'GB' })[0].country).toBe('GB')
  })
})

describe('데이터', () => {
  it('큰 미국 도시가 올바른 주로 들어 있다', () => {
    const has = (name: string, region: string) =>
      cities.some((c) => c.name === name && c.region === region && c.country === 'US')
    for (const [n, r] of [
      ['Houston', 'Texas'],
      ['Portland', 'Oregon'],
      ['Portland', 'Maine'],
      ['Philadelphia', 'Pennsylvania'],
      ['Austin', 'Texas'],
      ['Miami', 'Florida'],
      ['Boston', 'Massachusetts'],
      ['Dallas', 'Texas'],
      ['Paris', 'Texas'],
      ['New York', 'New York'],
      ['Washington', 'District of Columbia'],
    ]) {
      expect(has(n, r), `${n}, ${r}`).toBe(true)
    }
  })

  it('이름에 쉼표가 없다(저장 형식 "이름, 나라" 가 갈라지지 않게)', () => {
    expect(cities.filter((c) => c.name.includes(','))).toEqual([])
  })

  it('인구는 양의 정수이거나 없다', () => {
    for (const c of cities) {
      if (c.pop !== undefined) expect(Number.isInteger(c.pop) && c.pop > 0).toBe(true)
    }
  })
})
