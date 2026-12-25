/**
 * 이름으로 부르는 날 — 설날, 추석, 어린이날, Thanksgiving, Easter. 질문이 이름만 말해도 그날의 줄을 싣고, 며칠인지도
 * 글에 적는다(rawTables/extras). 한국의 음력 날은 한국 달력으로 센다. 순수: 시계도 모델도 없다.
 */
import { nthWeekday } from '@/lib/calendar-engine/plain/publicHolidays'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import { easterDate } from '@/lib/social/holidays'

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
type DayOf = (year: number) => string | null
const fixed =
  (m: number, d: number): DayOf =>
  (y) =>
    ymd(y, m, d)
/** 그 달의 n번째 요일(0 = 일요일, n = -1 이면 마지막). */
const nth =
  (m: number, weekday: number, n: number): DayOf =>
  (y) =>
    ymd(y, m, nthWeekday(y, m, weekday, n))
const lunar =
  (m: number, d: number): DayOf =>
  (y) => {
    const r = lunarToSolar(y, m, d)
    return r.ok ? ymd(r.solar.year, r.solar.month, r.solar.day) : null
  }
const thanksgiving = nth(11, 4, 4)

interface Holiday {
  re: RegExp
  name: Readonly<Record<SheetLang, string>>
  day: DayOf
}
const holiday = (en: string, ko: string, re: RegExp, day: DayOf): Holiday => ({
  re,
  name: { en, ko },
  day,
})

/** 위에서부터 읽는다 — '크리스마스 이브'가 '크리스마스'보다 먼저다. */
const HOLIDAYS: readonly Holiday[] = [
  holiday(
    'Seollal (Korean Lunar New Year)',
    '설날',
    /설날|구정|(?<![가-힣])설(?=\s*(?:전|후|연휴|명절|지나|쇠)|에(?:는|도)?(?![가-힣]))|\bseollal\b|\b(?:lunar|chinese|korean)\s+new\s+year\b/gi,
    lunar(1, 1)
  ),
  holiday('Chuseok', '추석', /추석|한가위|\bchuseok\b/gi, lunar(8, 15)),
  holiday("Buddha's Birthday", '부처님 오신 날', /부처님\s*오신\s*날|석가\s*탄신일/g, lunar(4, 8)),
  holiday("New Year's Eve", '12월 31일', /\bnew\s+year['’]?s\s+eve\b/gi, fixed(12, 31)),
  holiday(
    "New Year's Day",
    '새해 첫날',
    /\bnew\s+year['’]?s\s+day\b|신정|새해\s*첫\s*날/gi,
    fixed(1, 1)
  ),
  holiday(
    "Valentine's Day",
    '밸런타인데이',
    /\bvalentine(?:['’]?s\b|\s+day\b)(?:\s+day\b)?|[발밸]렌타인(?:\s*데이)?/gi,
    fixed(2, 14)
  ),
  holiday('White Day', '화이트데이', /화이트\s*데이|\bwhite\s+day\b/gi, fixed(3, 14)),
  holiday('Samiljeol (March 1)', '삼일절', /삼일절/g, fixed(3, 1)),
  holiday("Children's Day", '어린이날', /어린이\s*날/g, fixed(5, 5)),
  holiday("Parents' Day", '어버이날', /어버이\s*날/g, fixed(5, 8)),
  holiday('Korean Memorial Day', '현충일', /현충일/g, fixed(6, 6)),
  holiday('Liberation Day', '광복절', /광복절/g, fixed(8, 15)),
  holiday('Hangeul Day', '한글날', /한글날/g, fixed(10, 9)),
  holiday('Pepero Day', '빼빼로데이', /빼빼로\s*데이/g, fixed(11, 11)),
  holiday('Labor Day', '근로자의 날', /근로자의\s*날|노동절/g, fixed(5, 1)),
  holiday('Good Friday', '성금요일', /\bgood\s+friday\b(?=\s*(?:$|[?.!,]|weekend|for))/gi, (y) =>
    addDaysYmd(easterDate(y), -2)
  ),
  holiday('Easter', '부활절', /\beaster(?:\s+sunday)?\b|부활절/gi, easterDate),
  holiday('Martin Luther King Jr. Day', '마틴 루서 킹의 날', /\bmlk(?:\s+day)?\b/gi, nth(1, 1, 3)),
  holiday("Presidents' Day", '대통령의 날', /\bpresident(?:s['’]?|['’]s)\s+day\b/gi, nth(2, 1, 3)),
  holiday("Mother's Day", '어머니의 날', /\bmother['’]?s['’]?\s+day\b/gi, nth(5, 0, 2)),
  holiday('Memorial Day', '메모리얼 데이', /\bmemorial\s+day\b/gi, nth(5, 1, -1)),
  holiday("Father's Day", '아버지의 날', /\bfather['’]?s['’]?\s+day\b/gi, nth(6, 0, 3)),
  holiday('Juneteenth', '준틴스', /\bjuneteenth\b/gi, fixed(6, 19)),
  holiday(
    'Independence Day',
    '미국 독립기념일',
    /\b(?:fourth|4th)\s+of\s+july\b|\bindependence\s+day\b/gi,
    fixed(7, 4)
  ),
  holiday(
    "St. Patrick's Day",
    '성 패트릭의 날',
    /\b(?:st\.?|saint)\s+(?:patrick|paddy)['’]?s\s+day\b/gi,
    fixed(3, 17)
  ),
  holiday('Labor Day', '미국 노동절', /\blabou?r\s+day\b/gi, nth(9, 1, 1)),
  holiday('Halloween', '핼러윈', /\bhalloween\b|[할핼]로윈|핼러윈/gi, fixed(10, 31)),
  holiday('Thanksgiving', '추수감사절', /\bthanksgiving\b|추수\s*감사절/gi, thanksgiving),
  holiday('Black Friday', '블랙 프라이데이', /\bblack\s+friday\b|블랙\s*프라이데이/gi, (y) =>
    addDaysYmd(thanksgiving(y) ?? '', 1)
  ),
  holiday(
    'Christmas Eve',
    '크리스마스 이브',
    /\bchristmas\s+eve\b|크리스마스\s*이브/gi,
    fixed(12, 24)
  ),
  holiday('Christmas', '크리스마스', /\b(?:christmas|xmas)\b|크리스마스|성탄절/gi, fixed(12, 25)),
]

export interface NamedHoliday {
  at: number
  end: number
  name: Readonly<Record<SheetLang, string>>
  /** 그 해의 그날 — 셀 수 없는 해면 null. */
  day: DayOf
}

/** 글에 나온 이름 있는 날들(나온 순서). 겹치는 자리는 먼저 읽은 이름만. */
export function namedHolidays(text: string): NamedHoliday[] {
  const out: NamedHoliday[] = []
  for (const h of HOLIDAYS)
    for (const m of text.matchAll(h.re)) {
      const at = m.index ?? 0
      const end = at + m[0].length
      if (!out.some((x) => at < x.end && end > x.at))
        out.push({ at, end, name: h.name, day: h.day })
    }
  return out.sort((a, b) => a.at - b.at)
}
