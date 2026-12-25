/* ============================================================
   예시 인물(sample.ts)의 그 달 쉬운 달력 모델 — 서버 전용.
   ───────────────────────────────────────────────────────────
   /calendar/preview(예시 달력 전체)와 처음 온 /calendar(폼 위 'Example' 달, 성장 계획 #4)가 같은
   길을 쓴다 — 두 화면의 예시 달이 같은 엔진 출력이다(지어낸 데이터 없음). 맨 먼저 보이는 할 일 한 줄만
   예시 전용이다(exampleLines.ts) — 방문자의 달에서 같은 말을 다시 만나지 않게.

   - 예시도 보는 사람의 시계로 센다(정식 화면과 같은 하루 기준) — LA 에서 보면 LA 날짜.
   - 태어난 곳이 아닌 존의 새 빌드는 IP 당 분당 한도(allowSampleZoneBuild) — 넘으면 태어난 곳
     시계로(쿠키로 존을 바꿔 가며 빌드 · 캐시 행을 늘리는 남용 방지, 리뷰 CR5). 예시는 그대로 뜬다.
   - 같은 (달, 로케일, 하루 존)은 모두에게 같다. 서버 인스턴스가 기억하고(memoizedSampleMonth), 처음 뜬
     인스턴스는 모든 인스턴스가 나눠 쓰는 캐시 행부터 읽는다 — 배포 · 달 · 존마다 한 번만 계산한다.
   - 한도는 *계산* 을 지킨다. 행 읽기와 한도 조회를 나란히 띄우고, 행이 있으면 한도의 답을 기다리지
     않는다(만들 것이 없다). 행이 없을 때만 답을 기다려, 넘었으면 만들지 않고 태어난 곳 시계로 간다.
   - now 는 주입 가능(결정성 규약) — 한 번 읽은 now 로 오늘 · natal · deriver 를 맞춘다.
   ============================================================ */

import { headers } from 'next/headers'
import type { PlainCalendarModel, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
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
  readPlainMonthRow,
  recalledSampleMonth,
} from '../plainMonthServer'
import { deferToAfter } from '../deferWrite'
import { letPageOut } from '../letPageOut'
import { pageDayZoneInput } from '../dayBasisRequest'
import { SAMPLE_BIRTH, samplePlace, sampleWhoLine } from './sample'
import { withExampleLine } from './exampleLines'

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
  const monthOf = (d: ReturnType<typeof at>, zone: string, row?: Promise<PlainMonth | null>) =>
    memoizedSampleMonth(d.key, () =>
      loadPlainMonth({
        birth: BIRTH,
        natal: natalLoader(BIRTH, now, deferToAfter),
        ym: d.iso.slice(0, 7),
        locale,
        timeUnknown: false,
        now,
        deferWrite: deferToAfter,
        beforeBuild: letPageOut,
        dayZone: zone,
        row,
      })
    )

  let dayZone = resolveDayZone({ ...zoneInput, birthZone: BIRTH.timeZone })
  let day = at(dayZone)
  let month = await recalledSampleMonth(day.key)?.catch(() => undefined)
  if (!month && dayZone.differs) {
    // 한도 조회는 예전과 같은 때 · 같은 키로 나간다(이 인스턴스가 아직 모르는 존일 때).
    const allowed = allowSampleZoneBuild(day.key, getClientIp(await headers()))
    allowed.catch(() => undefined)
    const row = await readPlainMonthRow({
      birth: BIRTH,
      ym: day.iso.slice(0, 7),
      locale,
      now,
      dayZone: dayZone.timeZone,
    })
    if (row || (await allowed)) {
      month = await monthOf(day, dayZone.timeZone, Promise.resolve(row))
    } else {
      dayZone = resolveDayZone({ ...zoneInput, basisCookie: 'birth', birthZone: BIRTH.timeZone })
      day = at(dayZone)
    }
  }
  month ??= await monthOf(day, dayZone.timeZone)
  return plainCalendarModel({
    locale,
    todayIso: day.iso,
    timeZone: dayZone.timeZone,
    dayZone,
    timeUnknown: false,
    balanceStable: true,
    sample: true,
    who: `${sampleWhoLine(lang)} · ${samplePlace(lang)}`,
    months: [withExampleLine(month, day.iso, locale)],
    birthDate: BIRTH.birthDate,
  })
}
