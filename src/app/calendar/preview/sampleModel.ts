/* ============================================================
   예시 인물(sample.ts)의 그 달 쉬운 달력 모델 — 서버 전용.
   ───────────────────────────────────────────────────────────
   /calendar/preview(예시 달력 전체)와 처음 온 /calendar(폼 위 'Example' 달, 성장 계획 #4)가 같은
   길을 쓴다 — 두 화면의 예시 달이 같은 엔진 출력이다(지어낸 데이터 없음).

   - 예시도 보는 사람의 시계로 센다(정식 화면과 같은 하루 기준) — LA 에서 보면 LA 날짜.
   - 태어난 곳이 아닌 존의 새 빌드는 IP 당 분당 한도(allowSampleZoneBuild) — 넘으면 태어난 곳
     시계로(쿠키로 존을 바꿔 가며 빌드 · 캐시 행을 늘리는 남용 방지, 리뷰 CR5). 예시는 그대로 뜬다.
   - 같은 (달, 로케일, 하루 존)은 서버 인스턴스마다 한 번만 만든다(memoizedSampleMonth).
   - now 는 주입 가능(결정성 규약) — 한 번 읽은 now 로 오늘 · natal · deriver 를 맞춘다.
   ============================================================ */

import { headers } from 'next/headers'
import type { PlainCalendarModel } from '@/lib/calendar-engine/plain/plainTypes'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { resolveDayZone } from '@/lib/datetime/dayBasis'
import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'
import { getClientIp } from '@/lib/request-ip'
import {
  allowSampleZoneBuild,
  loadPlainMonth,
  memoizedSampleMonth,
  natalLoader,
  plainCalendarModel,
} from '../plainMonthServer'
import { deferToAfter } from '../deferWrite'
import { pageDayZoneInput } from '../dayBasisRequest'
import { SAMPLE_BIRTH, samplePlace, sampleWhoLine } from './sample'

export async function loadSampleCalendarModel(
  lang: 'ko' | 'en',
  now: Date = new Date()
): Promise<PlainCalendarModel> {
  const BIRTH = SAMPLE_BIRTH
  const locale = plainLocale(lang)
  const zoneInput = await pageDayZoneInput()
  const at = (z: ReturnType<typeof resolveDayZone>) => {
    const t = getNowInTimezone(z.timeZone, now)
    const iso = formatDateString(t.year, t.month, t.day)
    return { iso, key: `${iso.slice(0, 7)}|${locale}|${z.timeZone}` }
  }
  let dayZone = resolveDayZone({ ...zoneInput, birthZone: BIRTH.timeZone })
  let day = at(dayZone)
  if (dayZone.differs && !(await allowSampleZoneBuild(day.key, getClientIp(await headers())))) {
    dayZone = resolveDayZone({ ...zoneInput, basisCookie: 'birth', birthZone: BIRTH.timeZone })
    day = at(dayZone)
  }
  const todayIso = day.iso
  const ym = todayIso.slice(0, 7)
  const month = await memoizedSampleMonth(day.key, () =>
    loadPlainMonth({
      birth: BIRTH,
      natal: natalLoader(BIRTH, now, deferToAfter),
      ym,
      locale,
      timeUnknown: false,
      now,
      deferWrite: deferToAfter,
      dayZone: dayZone.timeZone,
    })
  )
  return plainCalendarModel({
    locale,
    todayIso,
    timeZone: dayZone.timeZone,
    dayZone,
    timeUnknown: false,
    balanceStable: true,
    sample: true,
    who: `${sampleWhoLine(lang)} · ${samplePlace(lang)}`,
    months: [month],
    birthDate: BIRTH.birthDate,
  })
}
