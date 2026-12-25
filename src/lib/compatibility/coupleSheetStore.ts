/**
 * 두 사람 상담의 사실지 — 저장된 글을 꺼내거나 만들고(coupleSheet), 이번 질문에 덧붙는 줄을 만든다
 * (COUNSELOR_FORM=sheet). 저장하는 글에는 이름이 없다: 이름 자리({A} · {B})는 꺼낸 뒤에 채운다.
 */
import type { CoupleTurnInput } from '@/lib/compatibility/compatCounselorContext'
import { withCoupleNames } from '@/lib/compatibility/couplePickedTimes'
import {
  buildCoupleSheet,
  coupleBirthStamp,
  coupleExtraRows,
  loadCoupleView,
  type CoupleInput,
} from '@/lib/compatibility/coupleSheet'
import { monthOnlyAsEnd } from '@/lib/destiny/askedSpan'
import { addDaysYmd, ymdInTz } from '@/lib/destiny/fullDate'
import {
  askedTimes,
  datesOf,
  eclipseLine,
  extrasBlock,
  firstOpenDay,
  SOON_DAYS,
} from '@/lib/destiny/sheetExtras'
import { sheetLine, type SheetPerson, type SheetSource } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { sheetFingerprint, sheetKeys, storedSheet, withSomeData } from '@/lib/destiny/sheetStore'
import { asksAboutEclipses, asksOfLoveDay } from '@/lib/destiny/turnNeeds'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'

/** 라우트의 언어는 ko 나 en 이다. */
type Turn = CoupleTurnInput & { lang: SheetLang }
type Seed = NonNullable<Turn['seeds'][number]>

const personOf = (seed: Seed): SheetPerson => ({
  birthDate: seed.date,
  birthTime: seed.time,
  birthTimeUnknown: seed.timeUnknown,
  birthCityUnknown: !!seed.source?.usedDefaultLocation,
  sex: seed.source?.usedDefaultGender ? null : seed.gender,
  timeZone: seed.timeZone,
  latitude: seed.latitude,
  longitude: seed.longitude,
})

/** 화면이 보내는 관계는 정해진 낱말이다 — 저장 키에 드는 값이라 그 밖의 글자는 뺀다. */
const relationOf = (relation: Turn['relation']) =>
  (relation ?? '').replace(/[^a-z]/gi, '').slice(0, 20)

function materials(turn: Turn) {
  const [a, b] = turn.seeds
  if (!a || !b) return null
  const input: CoupleInput = {
    a: personOf(a),
    b: personOf(b),
    relation: relationOf(turn.relation),
  }
  const sources = { saju: turn.sources.saju, astro: turn.sources.astro && turn.withAstro }
  return { input, opts: { now: turn.now, viewerTimeZone: turn.viewerTz, sources } }
}

const named = (text: string, { names, lang }: Turn) => {
  const [a, b] = [0, 1].map((i) => sanitizeForXmlTagBoundary(names?.[i] ?? ''))
  return withCoupleNames(text, [a, b], lang)
}

/** 첫 블록 전체 — 태어난 부분, 빈 줄, 오늘 부분. 자료가 하나도 없으면 던진다(라우트가 크레딧을 되돌린다). */
export async function ensureCoupleSheet(
  turn: Turn
): Promise<{ text: string; unavailable: SheetSource[] }> {
  const m = materials(turn)
  if (!m) throw new Error('couple sheet: a birth date could not be read')
  const { input, opts } = m
  const who = [
    sheetFingerprint(input.a),
    sheetFingerprint(input.b),
    input.relation || '-',
    turn.viewerTz,
    coupleBirthStamp(input, opts),
  ]
  const keys = sheetKeys('two', turn.lang, opts.sources, {
    birth: who,
    today: [...who, ymdInTz(turn.now, turn.viewerTz)],
  })
  const { birth, today, unavailable } = await storedSheet(keys, async () =>
    withSomeData(await buildCoupleSheet(input, { ...opts, lang: turn.lang }), opts.sources)
  )
  return { text: named(`${birth}\n\n${today}`, turn), unavailable }
}

/** 이번 질문에 덧붙는 한 덩이 — 없으면 ''. 어떤 때를 부르는지는 한 사람 상담과 같은 잣대다(askedTimes). */
export async function buildCoupleSheetExtras(turn: Turn): Promise<string> {
  const m = materials(turn)
  if (!m || (!m.opts.sources.saju && !m.opts.sources.astro)) return ''
  const { input, opts } = m
  const { lang, texts, viewerTz: timeZone, names } = turn
  // 둘 다 태어난 뒤의 해만.
  const from = [input.a.birthDate, input.b.birthDate].sort()[1]
  const today = ymdInTz(turn.now, timeZone)
  const { months, dates, yearMonths, stretch, soon } = askedTimes(texts, {
    birthYear: Number(from.slice(0, 4)),
    today,
    timeZone,
    names,
    fortnight: false,
  })
  const eclipses = opts.sources.astro && asksAboutEclipses(texts.slice(0, 1))
  if (![months, dates, yearMonths, stretch].some((x) => x.length) && !soon && !eclipses) return ''

  const v = await loadCoupleView(input, opts)
  // 사주의 해는 2월 초에 바뀐다.
  const years = [
    ...stretch,
    ...yearMonths,
    ...months.map((x) => (x.month === 1 ? x.year - 1 : x.year)),
  ]
  const rows = coupleExtraRows(
    v,
    {
      months,
      dates,
      yearMonths,
      years: [...new Set(years)],
      soon: soon ? datesOf({ from: today, through: addDaysYmd(today, SOON_DAYS - 1) }) : [],
      plan: !monthOnlyAsEnd(texts.map((t) => (typeof t === 'string' ? t : t.text))),
      from: firstOpenDay(turn.now, timeZone),
      forLove: asksOfLoveDay(texts),
    },
    lang
  )
  if (eclipses && v.sky)
    for (const [who, one] of [
      ['{A}', v.a],
      ['{B}', v.b],
    ] as const) {
      const side = { ...one, person: { ...one.person, timeZone } }
      rows.push(...sheetLine('eclipses', () => eclipseLine(side, lang, who)))
    }
  return named(extrasBlock(rows, lang), turn)
}
