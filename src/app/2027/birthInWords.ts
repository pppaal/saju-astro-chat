/* /2027 구매 카드의 "누구 생일로 만드나" — 버튼 위 한 줄에 쓰는 말(ko/en)과 '바꾸기' 폼에 채울 값.
   표시 전용이다: 구매 요청의 출생 본문은 UnlockYearReport 가 받은 birth 를 그대로 보낸다. */

import type { StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'
import { parseHourMinute } from '@/lib/saju/timeParse'

type Lang = 'ko' | 'en'

const NBSP = '\u00a0'
const pad2 = (n: number) => String(n).padStart(2, '0')

/** 아는 출생 시각 — 모르면 null. '00:00' 은 실제 자정이다. */
function knownTime(birth: YearReportBirthBody): { h: number; m: number } | null {
  return birth.birthTimeUnknown || !birth.birthTime ? null : parseHourMinute(birth.birthTime)
}

/** 'July 4, 1991, 8:00 PM, Tallahassee' — 모르는 시각 · 도시는 모른다고 적는다. */
export function birthInWords(birth: YearReportBirthBody, place: string | null, lang: Lang): string {
  const ko = lang === 'ko'
  const [y, mo, d] = birth.birthDate.split('-').map(Number)
  const date = ko
    ? `${y}년 ${mo}월 ${d}일`
    : new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString('en-US', {
        timeZone: 'UTC',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
  const t = knownTime(birth)
  let time = ko ? '시간 모름' : 'time unknown'
  if (t) {
    const h12 = t.h % 12 || 12
    time = ko
      ? `${t.h < 12 ? '오전' : '오후'}${NBSP}${h12}시${t.m ? `${NBSP}${t.m}분` : ''}`
      : `${h12}:${pad2(t.m)}${NBSP}${t.h < 12 ? 'AM' : 'PM'}`
  }
  // 도시 이름만 있고 좌표가 없으면 계산은 도시를 모르는 채로 한다 — 쓴 것처럼 적지 않는다.
  const where = (!birth.birthCityUnknown && place) || (ko ? '출생지 모름' : 'city unknown')
  return [date, time, where].join(', ')
}

/** '바꾸기' 폼에 채울 값 — 카드가 말한 그대로. 이름은 이 기기에 저장된 같은 생일의 것만. */
export function birthForForm(
  birth: YearReportBirthBody,
  place: string | null,
  stored: StoredBirthInfo | null
): StoredBirthInfo {
  const t = knownTime(birth)
  return {
    name: stored?.birthDate === birth.birthDate ? stored.name : undefined,
    birthDate: birth.birthDate,
    birthTime: t ? `${pad2(t.h)}:${pad2(t.m)}` : '00:00',
    birthTimeUnknown: !t,
    gender: birth.gender as StoredBirthInfo['gender'],
    // 좌표로만 아는 출생지('41.88°N, 87.63°W' — placeFallbackLabel)는 도시 이름이 아니다. 좌표는 아래에 그대로.
    city: place && !place.includes('°') ? place : undefined,
    latitude: birth.latitude,
    longitude: birth.longitude,
    timeZone: birth.timezone,
    savedAt: '',
  }
}
