/**
 * 사주 새해(입춘) 한 순간 → 보는 사람 존의 날짜 · 시각 · 존 이름(성장 계획 #6, /2027 첫 화면 한 줄).
 *
 * 브라우저에서도 쓰는 가벼운 모듈이다 — 엔진 표(절기표 · 간지)는 import 하지 않는다. 순간(UTC ISO)은
 * 서버가 엔진에서 받아 넘긴다(newYearInstant.ts — 미리보기의 입춘과 같은 KASI 순간). 여기서는 그 순간을
 * 존의 벽시계로 읽어 엔진 달력과 같은 꼴로 쓴다: 'Wed, Feb 3' · '8:46 PM' (calendarModel 의
 * calDateLong · calClock 와 같은 글 — 테스트가 묶는다). 초는 버린다(엔진 instantIn 과 같다).
 * 출생 정보는 쓰지 않는다 — 누구에게나 같은 순간을 그 사람 시계로 보여 줄 뿐이다.
 */

import { getDateComponentsInTimezone } from '@/lib/datetime/timezone'
import { tzLabelOf } from './tzLabel'

export interface NewYearClock {
  /** 'Wed, Feb 3' / '2월 3일 (수)'. */
  date: string
  /** '8:46 PM' / '오후 8시 46분' — 빈칸은 줄바꿈 없는 빈칸(keepTogether). */
  time: string
  /** 'Eastern time' / '미국 동부 시간'. */
  zone: string
  /** 'ET'. */
  abbr: string
}

/**
 * 줄바꿈 없는 빈칸으로 한 덩어리 — '5:46 PM' 이 줄 끝에서 '5:46' / 'PM' 으로 갈리지 않게(랜딩 · 미리보기 ·
 * 링크 미리보기 그림 · 'My 2027' 카드). 화면 글자는 같고 줄바꿈 자리만 없앤다.
 */
export const NBSP = '\u00a0'
export const keepTogether = (s: string): string => s.replace(/ /g, NBSP)

const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토']
const pad2 = (n: number) => String(n).padStart(2, '0')

/** Intl 이 아는 존인지 — 모르는 존을 기본 존으로 조용히 바꿔 읽지 않게 먼저 본다. */
function knownZone(tz: string): boolean {
  if (!tz) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** 입춘 순간을 tz 의 벽시계로. 모르는 존이거나 순간이 틀리면 null. */
export function newYearClockIn(utc: string, tz: string, lang: 'ko' | 'en'): NewYearClock | null {
  const ms = Date.parse(utc)
  if (!Number.isFinite(ms) || !knownZone(tz)) return null
  const p = getDateComponentsInTimezone(new Date(ms), tz)
  const w = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()
  const pm = p.hour >= 12
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12
  const label = tzLabelOf(tz, utc)
  if (lang === 'ko')
    return {
      date: `${p.month}월 ${p.day}일 (${DOW_KO[w]})`,
      time: keepTogether(`${pm ? '오후' : '오전'} ${h12}시${p.minute ? ` ${p.minute}분` : ''}`),
      zone: label.name.ko,
      abbr: label.abbr,
    }
  return {
    date: `${DOW_EN[w]}, ${MON_EN[p.month - 1]} ${p.day}`,
    time: keepTogether(`${h12}:${pad2(p.minute)} ${pm ? 'PM' : 'AM'}`),
    zone: label.name.en,
    abbr: label.abbr,
  }
}

// 'Europe/London' · 'America/Argentina/Buenos_Aires' 처럼 도시가 있는 존만 — 'UTC' · 'Etc/GMT+5' 는 보는
// 사람의 시계라고 부를 수 없다(서버의 strictIanaZone · fortune labelZone 과 같은 잣대).
const CITY_ZONE = /^[A-Za-z]+\/[A-Za-z0-9_+/-]+$/

/** 기기 존을 입춘 한 줄에 써도 되는지 — 도시 존이고 Intl 이 알면 그 이름, 아니면 null. */
export function cityZoneOrNull(tz: string | null | undefined): string | null {
  if (!tz || !CITY_ZONE.test(tz) || tz.startsWith('Etc/')) return null
  return knownZone(tz) ? tz : null
}
