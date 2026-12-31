/**
 * 두 사람 상담 자료의 바탕 — 누구를, 어떤 사이로, 어느 시계로 읽나. 표는 coupleRawTables 가 적는다.
 *
 * 짝으로 읽을 사이인지(readsAsCouple)는 여기서 정한다: 둘 다 만 18세가 넘고 mayBeACouple 인 사이. 아니면 연애와
 * 결혼에 관한 것을 싣지 않는다. 시계는 하나 — 보는 사람의 시간대(없으면 첫 사람의 출생 tz). 글에는 이름이 없고 이름
 * 자리({A} · {B})만 있다(withCoupleNames).
 */
import type { EvidenceLevel } from '@/lib/config/counselorVariant'
import {
  sheetYoung,
  type SheetOptions,
  type SheetPerson,
  type SheetView,
} from '@/lib/destiny/sheetRows'
import { SHEET_PILLARS, type SheetLang } from '@/lib/destiny/sheetWords'
import { headLine } from '@/lib/destiny/counselorSheet'
import { dayInWords, lastAndNextCivilBirthday } from '@/lib/destiny/fullDate'
import { mayBeACouple } from '@/lib/compatibility/counselor/relationConfig'
import { anyUnder18 } from '@/lib/compatibility/minors'
import { TRI_HAP } from '@/lib/compatibility/sajuSynastryData'

export interface CoupleInput {
  a: SheetPerson
  b: SheetPerson
  /** relationConfig 의 key. 모르면 비워 둔다. */
  relation?: string | null
}

export type CoupleOptions = Omit<SheetOptions, 'love'> & {
  /** 이미 짝이 아니라고 아는 호출자만 false 로 끈다. 켜는 값은 없다. */
  love?: boolean
  /** 자미두수도 싣나 — 사주와 점성을 함께 볼 때만 듣는다(rawTables/load withZiwei). */
  ziwei?: boolean
  /** 근거 구성의 단계(COUNSELOR_VARIANT). */
  evidence?: EvidenceLevel
}
/** 두 사람이 함께 보는 시계. */
export const zoneOf = (input: CoupleInput, opts: Pick<CoupleOptions, 'viewerTimeZone'>) =>
  opts.viewerTimeZone ?? input.a.timeZone

/** 짝으로 읽어도 되는가 — 라우트의 검사와 같고, 태어난 곳의 날짜로도 한 번 더 본다. */
export function readsAsCouple(input: CoupleInput, opts: Omit<CoupleOptions, 'sources'>): boolean {
  const viewerTimeZone = zoneOf(input, opts)
  const { now } = opts
  return (
    opts.love !== false &&
    mayBeACouple(input.relation) &&
    !anyUnder18([input.a.birthDate, input.b.birthDate], { now, timeZone: viewerTimeZone }) &&
    !sheetYoung(input.a, { now, viewerTimeZone }) &&
    !sheetYoung(input.b, { now, viewerTimeZone })
  )
}

const L = (lang: SheetLang, en: string, ko: string) => (lang === 'ko' ? ko : en)

export type Who = 'A' | 'B'
/** 이름 자리 — 꺼낸 뒤에 withCoupleNames 가 채운다. */
export const NAME: Readonly<Record<Who, string>> = { A: '{A}', B: '{B}' }
interface Two {
  a: SheetView
  b: SheetView
}
const sides = (v: Two): ReadonlyArray<readonly [Who, SheetView]> => [
  ['A', v.a],
  ['B', v.b],
]

/** 두 사람이 함께 채우는 삼합 — 저마다 한 글자는 내놓는다. 혼자서는 안 모이면 '합쳐야'. */
export function sharedTrios(v: Two, trios: typeof TRI_HAP = TRI_HAP) {
  const own = (one: SheetView, trio: readonly string[]) =>
    trio.flatMap((x) => {
      const at = SHEET_PILLARS.filter((k) => one.saju!.natal.pillars[k]?.branch === x)
      return at.length ? [{ x, at }] : []
    })
  return trios.flatMap(({ branches, element }) => {
    const [a, b] = [own(v.a, branches), own(v.b, branches)]
    const full = branches.every((x) => [...a, ...b].some((p) => p.x === x))
    return full && a.length && b.length ? [{ branches, element, a, b }] : []
  })
}

/** 화면의 첫 사람은 '나'다 — 말은 이 사람에게만 한다. */
const ASKER = { en: ' (the one who asks)', ko: '(묻는 사람)' }

/** 두 사람의 첫 줄 — 누가 언제 태어났나. */
export const headLines = (v: Two, lang: SheetLang): string[] =>
  sides(v).map(
    ([who, one]) => `${NAME[who]}${who === 'A' ? ASKER[lang] : ''}: ${headLine(one, lang)}`
  )

/** 오늘과 두 사람의 다음 생일. */
export function todayLine(v: Two & { today: string }, lang: SheetLang): string {
  const birthdays = sides(v).map(([who, one]) => {
    const { last, next } = lastAndNextCivilBirthday(one.person.birthDate, v.today)
    const now = last === v.today
    const turns = Number((now ? last : next).slice(0, 4)) - Number(one.person.birthDate.slice(0, 4))
    const day = dayInWords(next, lang, true)
    // 안전 규칙은 '자료나 대화에 만 18세 미만이라고 있으면'이라고 한다 — 나이를 셈하게 두지 않는다.
    const name = `${NAME[who]}${one.who.young ? L(lang, ' (under 18)', '(만 18세 미만)') : ''}`
    return L(
      lang,
      `${name} ${now ? 'today' : day}, turning ${turns}`,
      `${name} ${now ? '오늘' : `${day}에`} 만 ${turns}세`
    )
  })
  return L(
    lang,
    `Today is ${dayInWords(v.today, lang, true)}. Next birthdays: ${birthdays.join('; ')}.`,
    `오늘은 ${dayInWords(v.today, lang, true)}. 다음 생일: ${birthdays.join('; ')}.`
  )
}
