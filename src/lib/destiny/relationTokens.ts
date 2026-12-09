/**
 * 운 × 본명 관계 토큰(A3) — 한 문법을 DAILY 행·다음 세운·월운 타임라인·궁합 Timing 이 같이 쓴다.
 *
 * `<운글자><본명글자> <관계[,관계]> <기둥[,기둥]>` (乙庚 combine year,day · 卯午 break year),
 * 반합은 빠진 세 번째 지지, 삼합은 오행, 운 지지가 본명 공망이면 'void 申'. 관계 판정은
 * detectLuckRelationsAll(표 조회)이 한다 — 여기선 판정어 없이 이름만 적는다.
 * 예전 counselorContext 의 dailyRelationTail 을 옮긴 것(출력 바이트 동일, 테스트로 잠금).
 */
import { ELEMENT_KO_TO_EN } from '@/lib/saju/constants'
import type { LuckRelation } from '@/lib/saju/currentUnse'
import { getSibseong, BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import { SIBSIN_EN } from '@/lib/saju/sibsinLabels'
import type { FiveElement, YinYang } from '@/lib/saju/types'

type Locale = 'ko' | 'en'

/** 운 × 본명 관계의 기둥 라벨 — EN 은 단어(year/month/day/hour), KO 는 한 글자. */
export const PILLAR_WORD_EN: Record<string, string> = {
  year: 'year',
  month: 'month',
  day: 'day',
  time: 'hour',
}
export const PILLAR_WORD_KO: Record<string, string> = {
  year: '년',
  month: '월',
  day: '일',
  time: '시',
}
// DAILY 행의 짧은 관계어 — 판정 없는 표준 관계 이름(合·沖·破·害·怨嗔·刑·六合·半合·三合).
const DAILY_REL_EN: Record<string, string> = {
  천간합: 'combine',
  천간충: 'clash',
  지지충: 'clash',
  지지육합: 'union',
  지지형: 'punishment',
  지지파: 'break',
  지지해: 'harm',
  원진: 'resentment',
  반합: 'half-trine',
  지지삼합: 'trine',
}
const DAILY_REL_KO: Record<string, string> = {
  천간합: '합',
  천간충: '충',
  지지충: '충',
  지지육합: '육합',
  지지형: '형',
  지지파: '파',
  지지해: '해',
  원진: '원진',
  반합: '반합',
  지지삼합: '삼합',
}

/**
 * 반합의 빠진 세 번째 지지 표기. 시주를 모르면(includeHour=false) 그 지지가 가려진 시주에 있을
 * 수 있으므로 '없음' 을 단정하지 않고 본 세 기둥으로 한정한다(doctrine-F9).
 */
export function missingBranchTag(missing: string, locale: Locale, includeHour: boolean): string {
  if (locale === 'en') return includeHour ? `${missing} absent` : `${missing} not in year/month/day`
  return includeHour ? `${missing} 없음` : `${missing} 년/월/일에 없음`
}

/**
 * 관계 토큰 목록 — 같은 두 글자의 관계는 기둥이 달라도 같으므로 글자 쌍으로 묶고 기둥을 쉼표로
 * 잇는다(乙庚 combine year,day). 반합은 빠진 세 번째 지지, 삼합은 오행, 공망은 'void 申'.
 * 관계가 없으면 [].
 */
export function formatRelationTokens(
  rels: LuckRelation[],
  locale: Locale,
  includeHour: boolean
): string[] {
  const en = locale === 'en'
  const pw = en ? PILLAR_WORD_EN : PILLAR_WORD_KO
  const rw = en ? DAILY_REL_EN : DAILY_REL_KO
  const pairs = new Map<string, { chars: string; kinds: LuckRelation[]; pills: string[] }>()
  for (const r of rels) {
    if (r.kind === '지지삼합' || r.kind === '공망') continue
    const key = `${r.luckChar}${r.natalChar}`
    const g = pairs.get(key) ?? { chars: key, kinds: [], pills: [] }
    if (!g.pills.length)
      g.kinds = rels.filter(
        (x) => x.natalPillar === r.natalPillar && `${x.luckChar}${x.natalChar}` === key
      )
    if (!g.pills.includes(pw[r.natalPillar])) g.pills.push(pw[r.natalPillar])
    pairs.set(key, g)
  }
  const out: string[] = []
  for (const g of pairs.values()) {
    const half = g.kinds.find((k) => k.kind === '반합')
    const miss = half?.extra?.missing
      ? ` (${missingBranchTag(half.extra.missing, locale, includeHour)})`
      : ''
    out.push(
      `${g.chars} ${g.kinds.map((k) => rw[k.kind] ?? k.kind).join(',')} ${g.pills.join(',')}${miss}`
    )
  }
  const trines = rels.filter((r) => r.kind === '지지삼합')
  if (trines.length) {
    const el = trines[0].extra?.element ?? ''
    const elDisp = en ? (ELEMENT_KO_TO_EN[el] ?? el) : el
    out.push(
      `${trines[0].luckChar}${trines.map((t) => t.natalChar).join('')} ${rw['지지삼합']} ${trines.map((t) => pw[t.natalPillar]).join(',')} (${elDisp})`
    )
  }
  const voidHit = rels.find((r) => r.kind === '공망')
  if (voidHit) out.push(`${en ? 'void' : '공망'} ${voidHit.luckChar}`)
  return out
}

/** 관계가 없을 때의 꼬리 — 판정 없는 사실. */
export function noRelationLabel(locale: Locale): string {
  return locale === 'en' ? 'no natal relation' : '원국 관계 없음'
}

const STEM_INFO: Record<string, { el: string; yang: boolean }> = {
  甲: { el: '목', yang: true },
  乙: { el: '목', yang: false },
  丙: { el: '화', yang: true },
  丁: { el: '화', yang: false },
  戊: { el: '토', yang: true },
  己: { el: '토', yang: false },
  庚: { el: '금', yang: true },
  辛: { el: '금', yang: false },
  壬: { el: '수', yang: true },
  癸: { el: '수', yang: false },
}
const stemToSsot = (s: { el: string; yang: boolean }) => ({
  element: s.el as FiveElement,
  yin_yang: (s.yang ? '양' : '음') as YinYang,
})

/** 일간 day 기준 천간 other 의 십성(KO — 비견·식신 …). 표에 없으면 ''. */
export function sibsinOf(day: string, other: string): string {
  const d = STEM_INFO[day],
    o = STEM_INFO[other]
  if (!d || !o) return ''
  return getSibseong(stemToSsot(d), stemToSsot(o))
}

/** 일간 기준 (천간 십성/지지 정기 십성) — 'Direct Officer/Seven Killings' · '정관/편관'. */
export function tenGodsPair(
  dayStem: string,
  stem: string,
  branch: string,
  locale: Locale,
  opts: { honjap?: boolean } = {}
): string {
  const s = sibsinOf(dayStem, stem)
  const b = sibsinOf(dayStem, BRANCH_MAIN_QI[branch] ?? '')
  const lab = (x: string) => (locale === 'en' ? (x ? (SIBSIN_EN[x] ?? x) : '-') : x || '-')
  const honjap =
    opts.honjap && (s === '정관' || s === '편관') && (b === '정관' || b === '편관') && s !== b
  const hj = honjap ? (locale === 'en' ? ' = Officer-Killings Mix' : ' = 관살혼잡') : ''
  return `${lab(s)}/${lab(b)}${hj}`
}
