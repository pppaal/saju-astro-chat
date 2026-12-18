/* ============================================================
   /calendar/preview 샘플 규약 (감사 ui-run-18)
   ───────────────────────────────────────────────────────────
   예전엔 2026년 6월로 고정('Zoom in to today, June 15'), EN 화면에도 장소가
   '서울', 남의 샘플이라는 표시가 없었다. 이제 샘플 출생지 기준 '오늘'의 달을
   빌드하고, 상단 줄에 'Sample' 을 달고, 장소는 로케일 라벨을 쓴다.
   now 는 주입 가능 — 테스트가 날짜를 고정한다.
   ============================================================ */

import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'
import { formatBirthLine, formatDateEn, formatTime12En } from '../birthLine'

/** 샘플 본명 — 1995-02-09 06:40 Asia/Seoul Male (합성 예시). */
export const SAMPLE_BIRTH = {
  birthDate: '1995-02-09',
  birthTime: '06:40',
  gender: 'male' as const,
  latitude: 37.5665,
  longitude: 126.978,
  timeZone: 'Asia/Seoul',
}

export interface PreviewTarget {
  year: number
  month: number
  day: number
  iso: string
  /** 오늘+7일이 월을 넘으면 다음 달(정식 라우트와 같은 규약). */
  nextMonth: { year: number; month: number } | null
}

/** 샘플 출생지 기준 오늘 — 정식 라우트처럼 출생 tz 의 민용 날짜. */
export function previewTarget(now: Date = new Date()): PreviewTarget {
  const t = getNowInTimezone(SAMPLE_BIRTH.timeZone, now)
  const last = new Date(Date.UTC(t.year, t.month, 0)).getUTCDate()
  const nextMonth =
    t.day + 7 > last
      ? t.month === 12
        ? { year: t.year + 1, month: 1 }
        : { year: t.year, month: t.month + 1 }
      : null
  return {
    year: t.year,
    month: t.month,
    day: t.day,
    iso: formatDateString(t.year, t.month, t.day),
    nextMonth,
  }
}

export function samplePlace(lang: 'ko' | 'en'): string {
  return lang === 'ko' ? '서울' : 'Seoul'
}

/**
 * 상단 줄 — 남의 예시라는 표시를 앞에 단다. 출생 표기는 정식 화면과 같은 formatBirthLine
 * (EN 'Sample · Feb 9, 1995 · 6:40 AM'). 예전엔 EN 에도 한국식 '1995.2.9 06:40'(리뷰 6번).
 */
export function sampleWhoLine(lang: 'ko' | 'en'): string {
  const birth = formatBirthLine(SAMPLE_BIRTH.birthDate, SAMPLE_BIRTH.birthTime, false, lang)
  return `${lang === 'ko' ? '예시' : 'Sample'} · ${birth}`
}

/** EN 문장 속 샘플 출생 — 'Feb 9, 1995, 6:40 AM'(예시 안내·생년월일 입력 카드가 같이 쓴다). */
export function sampleBirthProseEn(): string {
  const time = formatTime12En(SAMPLE_BIRTH.birthTime)
  return `${formatDateEn(SAMPLE_BIRTH.birthDate)}${time ? `, ${time}` : ''}`
}

/**
 * 처음 온 /calendar 의 'Example' 달 이름표 옆 한 줄 — 남의(만든) 사람이라는 것과 출생 · 장소.
 * EN 'A made-up person, born Feb 9, 1995, 6:40 AM, Seoul'.
 */
export function sampleBornLine(lang: 'ko' | 'en'): string {
  return lang === 'ko'
    ? '만든 예시 인물 · 1995년 2월 9일 06:40, 서울생'
    : `A made-up person, born ${sampleBirthProseEn()}, ${samplePlace('en')}`
}

/** 월·일 티어 끝 안내 — 이 화면이 예시라는 것과 내 달력으로 가는 길. */
export function sampleNote(lang: 'ko' | 'en'): string {
  return lang === 'ko'
    ? '이 화면은 예시 차트예요(1995년 2월 9일 06:40, 서울생). 내 생년월일을 넣으면 내 달력이 열려요.'
    : `This is a sample chart (born ${sampleBirthProseEn()}, Seoul). Add your birth details to see your own calendar.`
}
