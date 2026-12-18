/**
 * 신년 리포트 v3 — 달력 파일(.ics)과 Google 캘린더 템플릿 링크. 순수 함수(서버 · 클라이언트 공용).
 *
 * - 날(day)과 구간(stretch)은 종일 일정(DTSTART;VALUE=DATE). 입춘 · 해 끝처럼 시각이 있는 날만
 *   UTC 시각으로 1시간 일정.
 * - UID 는 리포트 id + 엔진 ref 로 고정 — 같은 파일을 다시 넣어도 일정이 겹치지 않는다.
 * - 생일(솔라 리턴)은 화면 모델이 파일에 넣지 않는다(inFiles=false) — 파일에 출생 정보가 없다.
 *   설명에도 출생 값은 싣지 않는다(엔진 날짜와 글만).
 * - 줄 접기는 RFC 5545 대로 75옥텟(UTF-8) 단위 — 한글이 섞여도 글자를 자르지 않는다.
 * - url 이 있으면 URL: 속성을 단다(무료 미리보기 파일의 되돌아오는 링크 — share/icsBacklink).
 */

export interface IcsEvent {
  /** 'reportId-ref-2027@destinypal.com' 꼴 — 이 파일 안에서 고유. */
  uid: string
  title: string
  desc: string
  allDay: boolean
  /** 종일이면 'YYYYMMDD', 아니면 'YYYYMMDDTHHMMSSZ'. */
  start: string
  /** 종일이면 끝 다음 날(배타), 아니면 'YYYYMMDDTHHMMSSZ'. */
  end: string
  /** 한 개만 받을 때의 파일 이름. */
  file: string
  /** URL: 속성(절대 주소, 출생 정보 없음) — 무료 미리보기 파일만 단다. */
  url?: string
}

/** 'YYYY-MM-DD' → 'YYYYMMDD'. */
export const icsDate = (ymd: string): string => ymd.replace(/-/g, '')

/** ISO 시각 → 'YYYYMMDDTHHMMSSZ'(UTC, 초까지). */
export function icsUtc(iso: string, plusMinutes = 0): string {
  const t = new Date(Date.parse(iso) + plusMinutes * 60_000)
  return t
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '')
}

/** TEXT 값 이스케이프(RFC 5545 3.3.11). */
export function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

const utf8Len = (ch: string): number => {
  const c = ch.codePointAt(0) ?? 0
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
}

/** 한 줄을 75옥텟 단위로 접는다(이어지는 줄은 공백 한 칸으로 시작). */
export function icsFold(line: string): string {
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const n = utf8Len(ch)
    const limit = out.length === 0 ? 75 : 74
    if (bytes + n > limit) {
      out.push(cur)
      cur = ''
      bytes = 0
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

/** 일정들 → .ics 본문. stamp 는 'YYYYMMDDTHHMMSSZ'. */
export function buildIcs(events: IcsEvent[], stamp: string): string {
  const L = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DestinyPal//Year calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ]
  for (const e of events) {
    L.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`)
    if (e.allDay)
      L.push(`DTSTART;VALUE=DATE:${e.start}`, `DTEND;VALUE=DATE:${e.end}`, 'TRANSP:TRANSPARENT')
    else L.push(`DTSTART:${e.start}`, `DTEND:${e.end}`)
    L.push(icsFold(`SUMMARY:${icsEscape(e.title)}`), icsFold(`DESCRIPTION:${icsEscape(e.desc)}`))
    if (e.url) L.push(icsFold(`URL:${e.url}`))
    L.push('END:VEVENT')
  }
  L.push('END:VCALENDAR')
  return `${L.join('\r\n')}\r\n`
}

/** Google 캘린더 "일정 만들기" 템플릿 링크(휴대폰에서도 열린다 — .ics 가져오기는 컴퓨터에서만). */
export function googleCalendarUrl(e: Pick<IcsEvent, 'title' | 'desc' | 'start' | 'end'>): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${e.start}/${e.end}`,
    details: e.desc,
  })
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}
