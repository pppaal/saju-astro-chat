/**
 * 신년 리포트 v3 — 글쓴이(모델)에게 주는 <calendar> 브리프. 순수 함수.
 *
 * 엔진 달력(calendarModel)의 ref 마다 결 · 영역 · 날짜 · 정점 · Why 재료와, 그 ref 의 글이 쓸 수
 * 있는 날짜를 "적힌 그대로" 적는다(검사 validate.yearCalendarAllowed 와 같은 값 — 브리프와 검사가
 * 어긋나지 않는다). 한자는 빼고 준다(영어 브리프는 한글도) — 글에 옮겨 적지 않게, 태그는 화면이 그린다.
 * 출생 날짜·시각 자체는 생일 카드의 날짜 · 솔라 리턴 시각 말고는 적지 않는다.
 */
import type { Area } from './areas'
import {
  AREA_EMPHASIS,
  AREA_PLAIN,
  calClock,
  calDate,
  calRange,
  skySpreadOf,
  type Bi,
  type CalLang,
  type CalSkyPoint,
  type YearCalendar,
} from './calendarModel'
import { signatureLabel } from './calendarTemplates'
import { yearCalendarAllowed } from './validate'

const HANJA_RUN = /[㐀-䶿一-鿿豈-﫿]+\s*/g
const HANGUL_RUN = /[\uAC00-\uD7A3]+\s*/g
const noHanja = (s: string) => s.replace(HANJA_RUN, '').replace(/\s+/g, ' ').trim()
/** 영어 브리프에는 한글도 뺀다(영어 글에 옮겨 적지 않게). */
const plain = (s: string, lang: CalLang) => noHanja(lang === 'en' ? s.replace(HANGUL_RUN, '') : s)
const tags = (xs: Bi[], lang: CalLang) =>
  xs
    .map((x) => plain(x[lang], lang))
    .filter(Boolean)
    .join('; ')

const CALL_KIND = {
  skyQuiet: { ko: '사주는 바쁘고 별은 조용함', en: 'saju busy, your stars quiet' },
  sajuCalm: { ko: '사주는 잔잔하고 별은 바쁨', en: 'saju calm, your stars busy' },
  split: { ko: '두 읽기가 다른 삶의 쪽을 가리킴', en: 'the two point at different parts of life' },
} as const

export function formatYearCalendarForWriter(cal: YearCalendar, lang: CalLang): string {
  const ko = lang === 'ko'
  const Y = cal.targetYear
  const d = (x: string) => calDate(x, lang, Y)
  const list = (xs: string[]) => xs.map(d).join(', ') || '-'
  const clocks = (xs: string[]) => xs.map((c) => calClock(c, lang)).join(', ')
  const allowed = (path: string) => yearCalendarAllowed(cal, path)
  const area = (a: Area) => `${a} (${AREA_PLAIN[a][lang]})`
  /** 출생 시각 미상 점 — 날짜가 얼마나 움직이는지(글의 단서 문장이 이 폭을 따른다). */
  const spread = (p: CalSkyPoint | null) => {
    const w = skySpreadOf(p)
    if (!w) return ''
    if (w === 'eclipseContact')
      return ko
        ? ' | 식 날짜는 그대로, 내 점에 닿는지만 불확실'
        : ' | eclipse date is fixed, only the contact is uncertain'
    if (w === 'moon')
      return ko
        ? ' | 달 자리 미상: "아마도", 날짜가 몇 주~몇 달 움직일 수 있음, 동그라미 치라고 하지 않는다'
        : ' | Moon spot unknown: a maybe, the date can move by weeks or months, never say to circle it'
    return ko ? ' | 날짜가 한 주 이상 움직일 수 있음' : ' | the date can move a week or more'
  }
  const k = cal.clocks
  const out: string[] = []

  out.push(ko ? '# 해' : '# YEAR')
  out.push(
    ko
      ? `- 사주의 해: ${cal.year.pillar.name.ko}. 범위 ${cal.yearRange.label.ko} (${cal.tzLabel.name.ko}).`
      : `- Saju year: ${cal.year.pillar.name.en}. Range ${cal.yearRange.label.en} (${cal.tzLabel.name.en}).`,
    ko
      ? `- 입춘(사주의 새해): ${d(k.ipchun.date)} ${calClock(k.ipchun.time, 'ko')} (한국 ${d(k.ipchun.korea.date)} ${calClock(k.ipchun.korea.time, 'ko')}). 다음 입춘: ${d(k.nextIpchun.date)} ${calClock(k.nextIpchun.time, 'ko')} (한국 ${d(k.nextIpchun.korea.date)}).`
      : `- Ipchun (saju new year): ${d(k.ipchun.date)} at ${calClock(k.ipchun.time, 'en')} (Korea: ${d(k.ipchun.korea.date)}, ${calClock(k.ipchun.korea.time, 'en')}). Next Ipchun: ${d(k.nextIpchun.date)} at ${calClock(k.nextIpchun.time, 'en')} (Korea: ${d(k.nextIpchun.korea.date)}).`,
    ko
      ? `- 지난해: ${cal.year.previous.name.ko}. 다음 해: ${cal.year.next.name.ko}.`
      : `- Last year: ${cal.year.previous.name.en}. Next year: ${cal.year.next.name.en}.`,
    ko
      ? `- 개수: 구간 ${cal.counts.stretches}개(같은 쪽 ${cal.counts.clear}, 섞임 ${cal.counts.mixed}), your call ${cal.counts.calls}개, 표시한 날 ${cal.counts.days}개.`
      : `- Counts: ${cal.counts.stretches} stretches (${cal.counts.clear} clear, ${cal.counts.mixed} mixed), ${cal.counts.calls} your-call stretches, ${cal.counts.days} marked days.`,
    ko
      ? `- 동그라미 칠 셋(top3): ${cal.top3.join(', ') || '-'}`
      : `- The three to circle (top3): ${cal.top3.join(', ') || '-'}`
  )
  out.push(
    ko
      ? '- 머리 한 줄의 *강조* 낱말(영역 순, 점수 높은 순):'
      : '- Headline *emphasis* words (by area, strongest first):'
  )
  for (const a of cal.areas)
    out.push(
      `  - ${AREA_EMPHASIS[a.area][lang]} = ${area(a.area)}: ${a.refs.join(', ')}; ${
        a.allClear
          ? ko
            ? '모두 같은 쪽 → "같은 쪽을 가리킨다" 가능'
            : 'all clear, so "agree" is allowed'
          : ko
            ? '섞임 있음 → "같은 쪽" 금지, "만난다"로'
            : 'not all clear, so say "meet", never "agree"'
      }`
    )
  const g = allowed('headline')
  out.push(
    ko
      ? `- 전체 필드(headline · sentences · closing)에 쓸 수 있는 날짜: ${list(g.dates)}`
      : `- Dates allowed in headline, sentences and closing: ${list(g.dates)}`
  )

  out.push('', ko ? '# 구간(stretches — ref 마다 한 카드)' : '# STRETCHES (one card per ref)')
  for (const s of cal.stretches) {
    const a = allowed(`stretches.${s.ref}.line`)
    out.push(
      `- ${s.ref} | ${s.tone}${s.tone === 'mixed' ? (s.sameTexture === false ? (ko ? ' (반대 결)' : ' (opposite pulls)') : ko ? ' (비교 안 됨)' : ' (not comparable)') : ''} | ${area(s.area)} | ${calRange(s.from, s.to, lang, Y)} | ${ko ? '정점' : 'peak'} ${d(s.anchor)}${s.around ? (ko ? ' 무렵' : ' (around)') : ''}${s.peakRef ? ` (${s.peakRef})` : ''}${cal.top3.includes(s.ref) ? ' | top3' : ''}${spread(s.sky)}`,
      `  saju: ${tags(s.tags.saju, lang)}`,
      `  sky: ${tags(s.tags.sky, lang)}`,
      `  ${ko ? '쓸 수 있는 날짜' : 'dates you may write'}: ${list(a.dates)}`
    )
  }

  if (cal.calls.length) {
    out.push(
      '',
      ko
        ? '# YOUR CALL (전부를 카드 하나로 — 쉬는 때 · 좋은/나쁜 때가 아니다)'
        : '# YOUR CALL (one card for all of them; never rest, break, good or bad)'
    )
    for (const c of cal.calls)
      out.push(
        `- ${c.ref} | ${CALL_KIND[c.kind][lang]} | ${calRange(c.from, c.to, lang, Y)}`,
        `  saju: ${tags(c.tags.saju, lang)}`,
        `  sky: ${tags(c.tags.sky, lang)}`
      )
    out.push(
      `  ${ko ? '쓸 수 있는 날짜' : 'dates you may write'}: ${list(allowed('yourCall.line').dates)}`
    )
  }

  out.push('', ko ? '# 표시한 날(days — ref 마다 한 카드)' : '# MARKED DAYS (one card per ref)')
  for (const day of cal.days) {
    const a = allowed(`days.${day.ref}.line`)
    const time = day.time ? ` ${calClock(day.time, lang)}` : ''
    const birthdayClock =
      day.kind === 'birthday' && k.solarReturn ? calClock(k.solarReturn.time, lang) : null
    out.push(
      `- ${day.ref} | ${day.kind} | ${d(day.date)}${time}${day.koreaDate ? (ko ? ` (한국 ${d(day.koreaDate)})` : ` (Korea: ${d(day.koreaDate)})`) : ''}${day.alsoDate && day.alsoDate !== day.date ? (ko ? ` | 한국 설날 ${d(day.alsoDate)}` : ` | Korea's Seollal ${d(day.alsoDate)}`) : ''}${day.stretchRef ? ` | in ${day.stretchRef} (${day.tone})` : ''}${day.around ? (ko ? ' | 무렵' : ' | around') : ''}${day.top3 ? ' | top3' : ''}${spread(day.sky.find((p) => p.approx) ?? null)}`,
      `  saju: ${tags(day.tags.saju, lang) || '-'}`,
      `  sky: ${tags(day.tags.sky, lang) || '-'}`,
      `  ${ko ? '쓸 수 있는 날짜' : 'dates you may write'}: ${list(a.dates)}${birthdayClock ? (ko ? ` | 이 카드에서만 쓸 수 있는 시각: ${birthdayClock}` : ` | clock you may write on this card only: ${birthdayClock}`) : ''}`
    )
  }

  out.push('', ko ? '# 달(months — 키마다 한 줄)' : '# MONTHS (one entry per key)')
  for (const m of cal.months) {
    const a = allowed(`months.${m.key}.line`)
    const saju = m.saju
      .map((p) =>
        p.kind === 'month'
          ? `${p.name[lang]}${ko ? ' 달' : ' month'}${p.from ? ` ${ko ? '' : 'from '}${d(p.from)}${ko ? '부터' : ''}` : ''}`
          : `${p.name[lang]}${ko ? ' 해' : ' year'}${p.kind === 'prevYear' ? (ko ? '(지난해)' : ' (last year)') : ko ? '(다음 해)' : ' (next year)'}`
      )
      .join(', ')
    out.push(
      `- ${m.key} | saju: ${saju} | refs: ${[...m.stretchRefs, ...m.dayRefs].join(', ') || '-'}`,
      `  ${ko ? '쓸 수 있는 날짜' : 'dates you may write'}: ${list(a.dates)}`
    )
  }

  const sg = cal.signature
  out.push('', ko ? '# 서명' : '# SIGNATURE')
  out.push(
    ko
      ? `- label(그대로 옮겨 쓴다 — 미리보기와 같은 이름): ${signatureLabel(cal, lang)}`
      : `- label (copy it exactly, the preview shows the same name): ${signatureLabel(cal, lang)}`,
    `- ${ko ? '그림' : 'image'}: ${sg.saju.dayMaster.image ?? '-'} (${sg.saju.dayMaster.yinYang ?? '-'} ${sg.saju.dayMaster.element ?? '-'})`,
    `- saju: ${sg.saju.dominant ?? '-'}; ${tags(sg.tags, lang)}`,
    `- sky: ${sg.sky?.dominant ?? '-'}; shared: ${sg.shared ?? '-'}`,
    sg.yearEcho
      ? ko
        ? `- extra 를 쓴다: ${Y}년의 두 글자가 태어난 ${sg.yearEcho === 'time' ? '시' : sg.yearEcho === 'day' ? '날' : sg.yearEcho === 'month' ? '달' : '해'}의 두 글자와 같다.`
        : `- Write "extra": ${Y}'s two saju characters are the same pair as your birth ${sg.yearEcho === 'time' ? 'hour' : sg.yearEcho}.`
      : ko
        ? '- extra 는 쓰지 않는다.'
        : '- Leave out "extra".'
  )

  if (cal.unknown) {
    out.push(
      '',
      ko ? `# 볼 수 없는 것 — ${cal.unknown.title.ko}` : `# CANNOT SEE — ${cal.unknown.title.en}`
    )
    for (const it of cal.unknown.items) out.push(`- ${it.key}: ${plain(it.text[lang], lang)}`)
  }
  out.push(
    '',
    ko
      ? `시각은 입춘 · 다음 입춘의 시각(${clocks([k.ipchun.time, k.nextIpchun.time])})만 쓴다.`
      : `Clock times: only the Ipchun and next-Ipchun times (${clocks([k.ipchun.time, k.nextIpchun.time])}).`
  )
  return out.join('\n')
}
