/**
 * '내 캘린더에 넣기' — 종일 메모(.ics · Google 캘린더 템플릿 링크).
 *
 * 들어가는 것: 그날 등급 이름, 시트 한 줄, Good for / Try not to, '경향이지 약속이 아니다'.
 * 들어가지 않는 것: 출생 날짜 · 시각 · 장소 · 이름(어떤 입력도 받지 않는다). UID 는 날짜 +
 * 한 줄의 해시라 사람을 식별하지 않는다.
 *
 * 순수 함수(클라이언트에서도 쓴다 — 서버 전용 임포트 없음). DTSTAMP 는 호출부가 준 오늘.
 *
 * 성장 계획 #2 — 일정마다 되돌아오는 링크(URL: 속성 + 설명 끝 "Your full month: …" 한 줄,
 * share/icsBacklink). 링크는 맨 /calendar 라 출생 정보가 없다. UID 해시는 메모 본문만 쓰므로
 * 링크 줄을 더해도 같은 날의 UID 는 그대로다(다시 넣어도 겹치지 않는다).
 */
import { icsBacklinkLine, icsBacklinkUrl } from '@/lib/share/icsBacklink'

export interface CalendarNote {
  /** 'YYYY-MM-DD'. */
  iso: string
  title: string
  /** 본문 줄 — 줄바꿈으로 잇는다. */
  lines: string[]
}

const ymd = (iso: string) => iso.replace(/-/g, '')

function nextIso(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

/** RFC 5545 TEXT 이스케이프. */
export function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** 75 옥텟 줄 접기(UTF-8 바이트 기준, 멀티바이트 글자를 가르지 않는다). */
export function icsFold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    const limit = out.length === 0 ? 75 : 74 // 이어지는 줄은 앞 공백 1옥텟
    if (bytes + n > limit) {
      out.push(cur)
      cur = ''
      bytes = 0
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.map((l, i) => (i === 0 ? l : ` ${l}`)).join('\r\n')
}

/** 짧은 결정론 해시(FNV-1a) — UID 용. */
function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/** 메모 본문 + 빈 줄 + 되돌아오는 링크 한 줄. */
function describe(n: CalendarNote, lang: 'ko' | 'en'): string {
  return [...n.lines, '', icsBacklinkLine(lang)].join('\n')
}

export function buildIcs(
  notes: readonly CalendarNote[],
  todayIso: string,
  lang: 'ko' | 'en' = 'en'
): string {
  const L = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DestinyPal//Fortune calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ]
  for (const n of notes) {
    L.push(
      'BEGIN:VEVENT',
      `UID:${ymd(n.iso)}-${hash(n.title + n.lines.join('|'))}@destinypal`,
      `DTSTAMP:${ymd(todayIso)}T000000Z`,
      `DTSTART;VALUE=DATE:${ymd(n.iso)}`,
      `DTEND;VALUE=DATE:${ymd(nextIso(n.iso))}`,
      icsFold(`SUMMARY:${icsEscape(n.title)}`),
      icsFold(`DESCRIPTION:${icsEscape(describe(n, lang))}`),
      icsFold(`URL:${icsBacklinkUrl('cal_file')}`),
      'TRANSP:TRANSPARENT',
      'END:VEVENT'
    )
  }
  L.push('END:VCALENDAR')
  return `${L.join('\r\n')}\r\n`
}

/** Google 캘린더 '이벤트 만들기' 링크(종일) — 설명 끝에 같은 되돌아오는 줄. */
export function googleCalendarLink(n: CalendarNote, lang: 'ko' | 'en' = 'en'): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: n.title,
    dates: `${ymd(n.iso)}/${ymd(nextIso(n.iso))}`,
    details: describe(n, lang),
  })
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}
