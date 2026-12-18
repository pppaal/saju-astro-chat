/**
 * /2027 링크 미리보기(opengraph-image.tsx)의 글 — 성장 계획 #5. 엔진의 입춘 순간(ipchunUtcOf — 출생 정보 없이
 * 누구에게나 같은 순간)을 이름 붙은 고정 존의 시계로 적는다(en 은 미국 동부, ko 는 한국). 미리보기는 보는
 * 사람의 존을 모르므로 'your time' 이라 하지 않고 존 이름을 밝히며, 같은 순간을 다른 두 시계로 한 줄 더 적는다.
 * 서버 전용(절입표). 순수 — 시계를 읽지 않는다.
 */

import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { ipchunUtcOf } from '@/lib/destiny/yearReport/newYearInstant'
import { keepTogether, newYearClockIn } from '@/lib/destiny/yearReport/newYearClock'

const Y = YEAR_REPORT_TARGET_YEAR

export function year2027OgText(lang: 'ko' | 'en') {
  const utc = ipchunUtcOf(Y)
  const main = utc
    ? newYearClockIn(utc, lang === 'ko' ? 'Asia/Seoul' : 'America/New_York', lang)
    : null
  const others = utc
    ? (lang === 'ko'
        ? ['America/New_York', 'America/Los_Angeles']
        : ['America/Los_Angeles', 'Asia/Seoul']
      )
        .map((tz) => newYearClockIn(utc, tz, lang))
        .filter((c): c is NonNullable<typeof c> => !!c)
    : []
  if (lang === 'ko') {
    return {
      eyebrow: `DESTINYPAL · 나의 ${Y} 달력`,
      headline: main
        ? `나의 ${Y}은 ${main.date} ${main.time}(${main.zone})에 시작돼요`
        : `나의 ${Y}은 1월 1일이 아니라 입춘에 시작돼요`,
      sub: '사주는 봄의 첫날, 입춘에 새해를 시작해요. 1월 1일이 아니에요.',
      same: others.length
        ? `같은 순간: ${others.map((c) => `${c.date} ${c.time} ${c.abbr}`).join(' · ')}`
        : '',
      cta: `첫 중요한 몇 주는 무료 · destinypal.com/${Y}`,
    }
  }
  return {
    eyebrow: `DESTINYPAL · YOUR ${Y} CALENDAR`,
    // 날짜 · 시각 · 존은 한 덩어리 — 1200px 그림에서 'Wed, Feb' / '3, 8:46 PM ET' 로 갈리지 않고 둘째 줄에 통째로.
    headline: main
      ? `Your ${Y} starts ${keepTogether(`${main.date}, ${main.time} ${main.abbr}`)}`
      : `Your ${Y} starts at Ipchun, not Jan 1`,
    sub: `Korean saju starts the year at Ipchun, the first day of spring. Not Jan 1.${main ? ` Times shown in ${main.zone}.` : ''}`,
    same: others.length
      ? `Same moment: ${others.map((c) => `${c.date}, ${c.time} ${c.abbr}`).join(' · ')}`
      : '',
    cta: `See your first key weeks free · destinypal.com/${Y}`,
  }
}
