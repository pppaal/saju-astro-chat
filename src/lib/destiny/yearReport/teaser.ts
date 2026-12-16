/**
 * /2027 무료 미리보기 — 엔진 사실(buildYearReportFacts, astro 없이)만으로 만든다. LLM 0, 과금 0.
 *
 * 보여 주는 것(전부 사실표에서 그대로):
 *  1) 이 사람의 2027 사주년이 시작되는 순간 — 입춘, 보는 사람 tz 의 날짜·시각(미국은 2월 3일 저녁).
 *  2) 세운 천간이 일간과 만나는 관계를 한 문장 — 십성의 뜻(프롬프트 TERMS 와 같은 풀이)만,
 *     단정·예언 없이 "가리킨다".
 *  3) 날짜가 붙은 달 세 개 — 그 달 월주 × 본명 관계가 가장 뚜렷한 달(충·합·육합·삼합 우선),
 *     시간 순. 관계가 없는 달만 남으면 그 달 십성의 뜻으로.
 *
 * 순수 함수 — 시계를 읽지 않는다.
 */
import { ELEMENT_KO_TO_EN, STEMS } from '@/lib/saju/constants'
import { sibsinOf, PILLAR_WORD_EN } from '@/lib/destiny/relationTokens'
import type { LuckRelation } from '@/lib/saju/currentUnse'
import type { YearReportFacts } from './facts'

type Lang = 'ko' | 'en'

export interface YearTeaserMonth {
  n: number
  startDate: string
  lastDay: string
  /** 'Mar 5 – Apr 3' / '3월 5일 – 4월 3일'. */
  range: string
  line: string
}

export interface YearTeaser {
  targetYear: number
  /** 세운 간지(丁未)와 별칭. */
  pillar: { stem: string; branch: string; name: string }
  /** 입춘 — datesTz 의 날짜·시각. */
  start: { date: string; time: string; dateLabel: string; clockLabel: string }
  datesTz: string
  dayMasterLine: string
  months: YearTeaserMonth[]
  timeUnknown: boolean
}

const MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/** 'YYYY-MM-DD' → 'Feb 3' / '2월 3일' (기준 연도와 다르면 해를 붙인다). */
export function teaserDate(ymd: string, lang: Lang, baseYear?: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const withYear = baseYear !== undefined && y !== baseYear
  if (lang === 'ko') return `${withYear ? `${y}년 ` : ''}${m}월 ${d}일`
  return `${MONTHS_EN[m - 1]} ${d}${withYear ? `, ${y}` : ''}`
}

/** 'HH:MM' → '8:46 PM' / '오후 8시 46분'. */
export function teaserClock(hhmm: string, lang: Lang): string {
  const [h, m] = hhmm.split(':').map(Number)
  const pm = h >= 12
  const h12 = h % 12 === 0 ? 12 : h % 12
  if (lang === 'ko') return `${pm ? '오후' : '오전'} ${h12}시${m ? ` ${m}분` : ''}`
  return `${h12}:${String(m).padStart(2, '0')} ${pm ? 'PM' : 'AM'}`
}

const ELEM_NATIVE_KO: Record<string, string> = {
  목: '나무',
  화: '불',
  토: '흙',
  금: '쇠',
  수: '물',
}

/** '丁' → 'yin Fire' / '음의 불'. */
function stemWords(stem: string, lang: Lang): string {
  const i = STEMS.find((s) => s.name === stem)
  if (!i) return stem
  if (lang === 'ko') return `${i.yin_yang}의 ${ELEM_NATIVE_KO[i.element] ?? i.element}`
  return `${i.yin_yang === '음' ? 'yin' : 'yang'} ${ELEMENT_KO_TO_EN[i.element] ?? i.element}`
}

/** 십성 → 뜻(프롬프트 TERMS 와 같은 풀이, 이름은 쓰지 않는다). */
const TEN_GOD_MEANING: Record<string, { ko: string; en: string }> = {
  비견: { ko: '동료·자립', en: 'peers and self-reliance' },
  겁재: { ko: '경쟁·과감한 결정·자원 나눔', en: 'competition, bold moves and shared resources' },
  식신: { ko: '꾸준한 결과물·즐거움·손기술', en: 'steady output, enjoyment and craft' },
  상관: { ko: '표현·말하기·틀 깨기', en: 'self-expression, speaking up and breaking a format' },
  편재: { ko: '기회·거래·넓은 인맥', en: 'opportunities, deals and wider circles' },
  정재: { ko: '꾸준한 수입·관리·약속', en: 'steady income, careful management and commitments' },
  편관: { ko: '압박·도전·추진력', en: 'pressure, challenge and drive' },
  정관: { ko: '구조·책임·인정', en: 'structure, responsibility and recognition' },
  편인: {
    ko: '색다른 배움·직감·혼자만의 시간',
    en: 'unconventional learning, intuition and time alone',
  },
  정인: { ko: '도움·멘토·공부', en: 'support, mentors and study' },
}

/** 관계 종류의 무게 — 미리보기에 고를 달의 순서. 같은 글자 반복류는 고르지 않는다. */
const REL_WEIGHT: Record<string, number> = {
  지지충: 3,
  지지육합: 3,
  지지삼합: 3,
  천간합: 2,
  천간충: 2,
  반합: 2,
  지지형: 2,
  지지파: 1,
  지지해: 1,
  원진: 1,
  공망: 1,
}

const PILLAR_WORD_KO_FULL: Record<string, string> = {
  year: '년주',
  month: '월주',
  day: '일주',
  time: '시주',
}

function relationPhrase(r: LuckRelation, lang: Lang): string {
  const pEn = `your ${PILLAR_WORD_EN[r.natalPillar] ?? r.natalPillar} pillar`
  const pKo = PILLAR_WORD_KO_FULL[r.natalPillar] ?? r.natalPillar
  const el = r.extra?.element
  const elEn = el ? (ELEMENT_KO_TO_EN[el] ?? el) : ''
  const elKo = el ? (ELEM_NATIVE_KO[el] ?? el) : ''
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  switch (r.kind) {
    case '지지충':
    case '천간충':
      return L(
        `${pKo}와 밀고 당기는 달 — 변화와 움직임`,
        `push and pull with ${pEn} — change and movement`
      )
    case '천간합':
      return L(`${pKo}와 끌어당겨 묶이는 달`, `a combine with ${pEn} — things pulled together`)
    case '지지육합':
      return L(`${pKo}와 협력하는 결속의 달`, `a union with ${pEn} — a cooperative bond`)
    case '지지삼합':
      return L(
        `원국과 ${elKo} 기운의 강한 동맹이 모이는 달`,
        `a full alliance of ${elEn} with your chart — strong, focused energy`
      )
    case '반합':
      return L(
        `${pKo}와 세 번째를 기다리는 반쪽 동맹`,
        `half an alliance with ${pEn}, waiting for its missing third`
      )
    case '지지형':
      return L(
        `${pKo}와 인내나 규칙을 시험하는 마찰`,
        `friction with ${pEn} that tests patience or rules`
      )
    case '지지파':
      return L(
        `${pKo} 쪽에서 무언가 끊기거나 다시 짜이는 달`,
        `something interrupted or reworked around ${pEn}`
      )
    case '지지해':
      return L(`${pKo} 쪽의 작은 오해·어긋남`, `small misreadings around ${pEn}`)
    case '원진':
      return L(`${pKo}와의 미묘한 짜증`, `a subtle irritation with ${pEn}`)
    case '공망':
      return L(
        `가볍고 덜 잡히는 달 — 계획을 한 번 더 확인`,
        `a lighter, less anchored stretch — plans need a second check`
      )
    default:
      return ''
  }
}

function strongest(rels: LuckRelation[]): { rel: LuckRelation | null; score: number } {
  let best: LuckRelation | null = null
  let bestW = 0
  for (const r of rels) {
    const w = REL_WEIGHT[r.kind] ?? 0
    if (w > bestW) {
      best = r
      bestW = w
    }
  }
  // 같은 최고 무게면 관계 수가 많은 달을 앞세운다(소수점 가산).
  const extra = rels.filter((r) => (REL_WEIGHT[r.kind] ?? 0) > 0).length / 100
  return { rel: best, score: bestW + (best ? extra : 0) }
}

export function buildYearTeaser(f: YearReportFacts, lang: Lang): YearTeaser {
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  const day = f.saju.dayMaster.stem
  const yStem = f.year.stem
  const tenGod = sibsinOf(day, yStem)
  const meaning = TEN_GOD_MEANING[tenGod]
  const yearWords = stemWords(yStem, lang)
  const dmWords = stemWords(day, lang)
  const dayMasterLine = meaning
    ? L(
        `${f.targetYear}년의 ${yearWords}은 당신의 일간(${dmWords})과 만나요 — 사주에서 이 조합은 ${meaning.ko}의 결을 가리켜요.`,
        `In ${f.targetYear} the year's ${yearWords} meets your ${dmWords} day master — in Saju that pairing points to ${meaning.en}.`
      )
    : L(
        `${f.targetYear}년의 ${yearWords}이 당신의 일간(${dmWords})과 만나요.`,
        `In ${f.targetYear} the year's ${yearWords} meets your ${dmWords} day master.`
      )

  const scored = f.months.map((m) => ({ m, ...strongest(m.relations) }))
  const picked = [...scored]
    .sort((a, b) => b.score - a.score || a.m.n - b.m.n)
    .slice(0, 3)
    .sort((a, b) => a.m.n - b.m.n)

  const months: YearTeaserMonth[] = picked.map(({ m, rel }) => {
    let line = rel ? relationPhrase(rel, lang) : ''
    if (!line) {
      const tg = TEN_GOD_MEANING[sibsinOf(day, m.stem)]
      line = tg ? L(`${tg.ko}의 결이 도드라지는 달`, `a month that leans toward ${tg.en}`) : ''
    }
    return {
      n: m.n,
      startDate: m.startDate,
      lastDay: m.lastDay,
      range: `${teaserDate(m.startDate, lang, f.targetYear)} – ${teaserDate(m.lastDay, lang, f.targetYear)}`,
      line,
    }
  })

  const nickname = L(`불의 양`, `Fire Goat`)
  return {
    targetYear: f.targetYear,
    pillar: {
      stem: f.year.stem,
      branch: f.year.branch,
      // 2027 = 丁未 만 지원(대상 연도 고정). 다른 해가 오면 간지만.
      name: f.year.stem === '丁' && f.year.branch === '未' ? nickname : `${yStem}${f.year.branch}`,
    },
    start: {
      date: f.year.start.date,
      time: f.year.start.time,
      dateLabel: teaserDate(f.year.start.date, lang, f.targetYear),
      clockLabel: teaserClock(f.year.start.time, lang),
    },
    datesTz: f.datesTz,
    dayMasterLine,
    months,
    timeUnknown: f.meta.timeUnknown,
  }
}
