/**
 * 두 사람 상담의 계산 원본 표 — 저장된 글을 꺼내거나 만들고(coupleRawTables), 이번 질문에 덧붙는 표를 만든다
 * (COUNSELOR_FORM=long · sheet). 저장하는 글에는 이름이 없다: 이름 자리({A} · {B})는 꺼낸 뒤에 채운다.
 */
import { isLong } from '@/lib/config/counselorForm'
import type { CoupleTurnInput } from '@/lib/compatibility/compatCounselorContext'
import { coupleNeeds } from '@/lib/compatibility/coupleManifest'
import { buildCoupleMenu, buildCoupleMustTell } from '@/lib/compatibility/coupleMustTell'
import { withCoupleNames } from '@/lib/compatibility/couplePickedTimes'
import {
  buildCoupleRawExtras,
  buildCoupleRawTables,
  coupleRawBirthStamp,
  loadCoupleRaw,
} from '@/lib/compatibility/coupleRawTables'
import { NAME, type CoupleInput } from '@/lib/compatibility/coupleSheet'
import { coupleFacts, type AnswerFacts } from '@/lib/counselor/answerCheck'
import { ymdInTz } from '@/lib/destiny/fullDate'
import type { MissingTable } from '@/lib/destiny/counselorSheet'
import type { TellQuestion } from '@/lib/destiny/mustTell'
import { missingNote } from '@/lib/destiny/rawTables/check'
import { NO_EXTRAS, type RawExtras } from '@/lib/destiny/rawTables/extras'
import { knownOf } from '@/lib/destiny/rawTables/known'
import { without } from '@/lib/destiny/rawTables/whole'
import type { SheetPerson, SheetSource } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { sheetFingerprint, sheetKeys, storedSheet } from '@/lib/destiny/sheetStore'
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
  const opts = { now: turn.now, viewerTimeZone: turn.viewerTz, sources, ziwei: isLong() }
  return { input, opts }
}

/** 두 사람에게 무엇이 있고 없나 — 긴 부탁이 읽는다(knownOf). 날짜를 읽지 못하면 비어 있다. */
export function coupleKnown(turn: Turn): Partial<ReturnType<typeof knownOf>> {
  const m = materials(turn)
  return m ? knownOf([m.input.a, m.input.b], { now: turn.now, viewerTimeZone: turn.viewerTz }) : {}
}

const named = (text: string, { names, lang }: Turn) => {
  const [a, b] = [0, 1].map((i) => sanitizeForXmlTagBoundary(names?.[i] ?? ''))
  return withCoupleNames(text, [a, b], lang)
}

/** 메모에서 묻는 사람의 자리. 둘 중 꼭 한 사람의 이름이 묻는 사람의 이름일 때만 안다. */
const askersPlace = ({ names, asker }: Pick<Turn, 'names'> & { asker?: string | null }) => {
  const same = [0, 1].map((i) => !!asker && names?.[i]?.trim() === asker.trim())
  return same[0] === same[1] ? null : same[0] ? NAME.A : NAME.B
}

/** 한국어 메모는 묻는 사람을 이름이 아니라 "묻는 사람"으로 적는다: 이름으로 적으면 답도 그 이름을 되풀이했다. */
const toAsker = (text: string, turn: Turn & { asker?: string | null }): string => {
  const place = turn.lang === 'ko' ? askersPlace(turn) : null
  return named(place ? text.replaceAll(place, '묻는 사람') : text, turn)
}

/** 첫 블록 전체 — 태어난 부분, 오늘 부분, 긴 답이면 골라 둔 사실과 때. 자료가 하나도 없으면 던진다(라우트가 크레딧을 되돌린다). */
export async function ensureCoupleSheet(
  turn: Turn & { asker?: string | null }
): Promise<{ text: string; unavailable: SheetSource[]; missing: MissingTable[] }> {
  const m = materials(turn)
  if (!m) throw new Error('couple sheet: a birth date could not be read')
  const { input, opts } = m
  const who = [
    sheetFingerprint(input.a),
    sheetFingerprint(input.b),
    input.relation || '-',
    turn.viewerTz,
    coupleRawBirthStamp(input, opts),
  ]
  const { sources, ziwei } = opts
  const long = isLong()
  const keys = sheetKeys(
    'two',
    turn.lang,
    { ...sources, ziwei, menu: long },
    {
      birth: who,
      today: [...who, ymdInTz(turn.now, turn.viewerTz)],
    }
  )
  const { lang } = turn
  const {
    birth,
    today,
    menu = '',
    unavailable,
    missing = [],
  } = await storedSheet(keys, {
    people: [input.a, input.b],
    lang,
    sources,
    make: (on) => buildCoupleRawTables(input, { ...opts, lang, sources: on }),
    needs: (on) => coupleNeeds(input, { ...opts, lang, sources: on }),
    ...(long
      ? {
          menu: (sheet, withZiwei) =>
            buildCoupleMenu(input, {
              ...opts,
              lang,
              sources: without(sources, sheet.unavailable),
              ziwei: withZiwei,
            }),
        }
      : {}),
  })
  const tables = named(`${birth}\n\n${today}`, turn)
  return { text: menu ? `${tables}\n\n${toAsker(menu, turn)}` : tables, unavailable, missing }
}

/** 이번 질문에 덧붙는 표. 어떤 때를 부르는지는 한 사람 상담과 같은 잣대다(askedTimes). */
export async function buildCoupleSheetExtras(turn: Turn): Promise<RawExtras> {
  const m = materials(turn)
  if (!m || (!m.opts.sources.saju && !m.opts.sources.astro)) return NO_EXTRAS
  const { texts, names, lang } = turn
  const { text, missing } = await buildCoupleRawExtras(m.input, { ...m.opts, texts, names, lang })
  return { text: named(text, turn), missing }
}

/**
 * 이 질문에서 빠지면 안 되는 이야기 — 표에서 코드가 고른 메모(coupleMustTell). 짧은 답에만. 없으면 ''.
 */
export async function buildCoupleSheetNotes(
  turn: Turn & Omit<TellQuestion, 'lang'> & { asker?: string | null }
): Promise<string> {
  const m = materials(turn)
  if (!m || (!m.opts.sources.saju && !m.opts.sources.astro)) return ''
  const { question, earlier, lang, fresh, names, long, ziwei } = turn
  const list = await buildCoupleMustTell(m.input, {
    ...m.opts,
    names,
    question,
    earlier,
    lang,
    fresh,
    long,
    ziwei,
  })
  return toAsker(list, turn)
}

/** 이번에 없는 표를 알리는 한 줄 — 없으면 ''. */
export const coupleMissingNote = (missing: readonly MissingTable[], turn: Turn): string =>
  named(missingNote(missing, turn.lang), turn)

/** 다 쓴 답을 맞춰 볼 두 사람의 자료(counselor/answerGate) — 표를 만든 것과 같은 사람, 같은 때. */
export async function coupleAnswerFacts(
  turn: Turn & { asker?: string | null }
): Promise<AnswerFacts | null> {
  const m = materials(turn)
  if (!m || (!m.opts.sources.saju && !m.opts.sources.astro)) return null
  const place = askersPlace(turn)
  const seat = place === null ? null : place === NAME.A ? 0 : 1
  return coupleFacts(await loadCoupleRaw(m.input, m.opts), [turn.names?.[0], turn.names?.[1]], seat)
}
