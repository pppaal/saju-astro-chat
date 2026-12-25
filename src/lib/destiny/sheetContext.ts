/**
 * 한 사람 상담의 사실지 — 요청 몸에서 사람을 읽고(sheetPersonOf), 저장된 글을 꺼내거나 만든다. 첫 질문과 들어올
 * 때의 워밍이 ensureCounselorContext 를 지나 같은 키로 여기에 온다(COUNSELOR_FORM=sheet).
 */
import type {
  CounselorBirthInput,
  CounselorContextResult,
} from '@/lib/destiny/counselorContextCache'
import { resolveUserTz, type DestinySources } from '@/lib/destiny/counselorRequest'
import { buildCounselorSheet, sheetBirthStamp } from '@/lib/destiny/counselorSheet'
import { lastAndNextCivilBirthday, ymdInTz } from '@/lib/destiny/fullDate'
import { sheetYoung, type SheetPerson } from '@/lib/destiny/sheetRows'
import { sheetFingerprint, sheetKeys, storedSheet, withSomeData } from '@/lib/destiny/sheetStore'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { normalizeGender } from '@/lib/utils/gender'

/** 옛 자료와 같은 정규화 — 시간 미상이면 정오, 태어난 곳을 모르면 시간대의 기준 좌표. */
export function sheetPersonOf(body: CounselorBirthInput): SheetPerson {
  const { birthDate = '', latitude, longitude } = body
  const anchor = resolveBirthTimeAnchor(body.birthTime, body.birthTimeUnknown)
  const timeZone = resolveBirthTimezone(
    {
      timezone: body.timezone,
      latitude: body.birthCityUnknown ? undefined : latitude,
      longitude: body.birthCityUnknown ? undefined : longitude,
    },
    { context: 'counselorSheet' }
  )
  const sex = normalizeGender(body.gender)
  return {
    birthDate,
    birthTime: anchor.time,
    birthTimeUnknown: anchor.timeUnknown,
    birthCityUnknown:
      !!body.birthCityUnknown || (latitude === undefined && longitude === undefined),
    sex: sex === 'male' || sex === 'female' ? sex : null,
    timeZone,
    latitude: latitude ?? defaultLatitudeFor(timeZone),
    longitude: longitude ?? defaultLongitudeFor(timeZone),
  }
}

/** 턴의 나이 줄이 읽는 값 — 사실지의 '다음 생일' 줄과 같은 사람, 같은 오늘(보는 사람의 날짜)에서. */
export function sheetAge(body: CounselorBirthInput, now: Date): { age: number; under18: boolean } {
  const person = sheetPersonOf(body)
  const viewerTimeZone = resolveUserTz(body)
  const { last } = lastAndNextCivilBirthday(person.birthDate, ymdInTz(now, viewerTimeZone))
  return {
    age: Number(last.slice(0, 4)) - Number(person.birthDate.slice(0, 4)),
    under18: sheetYoung(person, { now, viewerTimeZone }),
  }
}

export async function ensureSheetContext(
  body: CounselorBirthInput,
  userId: string,
  lang: 'ko' | 'en',
  sources: DestinySources,
  now: Date
): Promise<CounselorContextResult> {
  const person = sheetPersonOf(body)
  const viewerTimeZone = resolveUserTz(body)
  const who = [userId, sheetFingerprint(person), sheetBirthStamp(person, { now, viewerTimeZone })]
  const keys = sheetKeys('one', lang, sources, {
    birth: who,
    today: [...who, ymdInTz(now, viewerTimeZone)],
  })
  const { birth, today, unavailable } = await storedSheet(keys, async () =>
    withSomeData(await buildCounselorSheet(person, { now, viewerTimeZone, lang, sources }), sources)
  )
  return {
    stableContext: birth,
    dailyContext: today,
    ...(unavailable.length ? { unavailable } : {}),
  }
}
