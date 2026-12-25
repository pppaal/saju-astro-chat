// src/components/tarot/table/keepCalendar.ts
//
// 다시 볼 날을 손님의 달력에 넣는 파일(.ics). 저장하는 곳이 없으므로 이 파일이 약속의 전부다.
// 달력은 남이 볼 수도 있어 제목은 아무 말도 하지 않고, 질문은 넣지 않는다. 손님이 달력에 적으라고
// 쓴 한 줄만 메모에 들어간다.

import { icsDate, icsEscape, icsFold } from '@/lib/destiny/yearReport/ics'
import { ICS_SITE } from '@/lib/share/icsBacklink'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { daysAfter, ymdOf } from './days'

const TITLE: Pair = { en: 'Look back at your cards', ko: '그날의 카드 다시 보기' }
const READINGS_AT = `${ICS_SITE}/tarot/history`
const NOTE: Pair = {
  en: `You kept a tarot page and picked this day to look at it again. Your readings are at ${READINGS_AT}`,
  ko: `타로 페이지를 간직하면서 다시 보기로 한 날이에요. 내 리딩은 여기 있어요: ${READINGS_AT}`,
}
const RIGHT_IF: Pair = { en: 'You’d know it was right if:', ko: '맞았다고 볼 기준:' }

export interface LookBack {
  readonly on: Date
  /** "무엇을 보면 맞았다고 할까요?" 에 적은 말. */
  readonly line: string
  readonly lang: TableLang
  /** 같은 페이지를 다시 넣어도 일정이 둘이 되지 않게 하는 이름. */
  readonly id: string
}

export function lookBackIcs({ on, line, lang, id }: LookBack, now: Date = new Date()): string {
  const note = [say(NOTE, lang), line && `${say(RIGHT_IF, lang)} ${line}`].filter(Boolean)
  const stamp = now
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '')
  const rows = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DestinyPal//Tarot//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:tarot-${id}@destinypal.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(ymdOf(on))}`,
    `DTEND;VALUE=DATE:${icsDate(ymdOf(daysAfter(on, 1)))}`,
    `SUMMARY:${icsEscape(say(TITLE, lang))}`,
    `DESCRIPTION:${icsEscape(note.join('\n\n'))}`,
    `URL:${READINGS_AT}`,
    'TRANSP:TRANSPARENT',
    // 그날 아침 9시에 한 번.
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(say(TITLE, lang))}`,
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${rows.map(icsFold).join('\r\n')}\r\n`
}

export function downloadIcs(text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'look-back.ics'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
