// 입춘 표 — "내 띠 찾기"(findAnimal.ts)가 쓰는 해마다의 입춘 날짜. 서버 전용(절기표가 크다).
//
// 입춘 시각은 사주 엔진과 같은 KASI 절기표(getSolarTermKST)에서 온다 — 사이트의 년주 · 세운이
// 바뀌는 바로 그 순간. 그 순간이 든 날짜를 보는 사람의 존과 한국(KST)으로 각각 적는다.

import { getSolarTermKST } from '@/lib/saju/constants'
import { zonedDateParts } from './zodiacDaily'
import type { IpchunTable } from './findAnimal'

const pad = (n: number) => String(n).padStart(2, '0')

function ymdIn(instant: Date, timeZone: string): string {
  const { y, m, d } = zonedDateParts(instant, timeZone)
  return `${y}-${pad(m)}-${pad(d)}`
}

/** [fromYear, toYear] 의 입춘 날짜(보는 사람 존 · KST). 표 밖의 해는 빠진다(findAnimal 이 근사). */
export function buildIpchunTable(fromYear: number, toYear: number, timeZone: string): IpchunTable {
  const out: IpchunTable = {}
  for (let y = fromYear; y <= toYear; y++) {
    const t = getSolarTermKST(y, 2)
    if (!t) continue
    out[y] = { local: ymdIn(t, timeZone), kst: ymdIn(t, 'Asia/Seoul') }
  }
  return out
}
