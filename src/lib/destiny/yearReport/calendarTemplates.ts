/**
 * 신년 리포트 v3 — 글 필드마다의 결정론 템플릿(ko/en). LLM 없음, 순수 함수.
 *
 * 글쓴이(모델)의 필드가 검사(validate.ts)에 걸리면 그 필드만 이 템플릿으로 바꾼다. 모델 JSON 이
 * 두 번 다 깨지면 리포트 전체가 이 템플릿이다. 그래서 템플릿은 검사 규칙을 스스로 통과해야
 * 한다(tests/lib/destiny/yearReport.calendarText.test.ts 가 A/B/C × ko/en 으로 확인).
 *
 * 쓰는 말: 사주 · 점성을 처음 듣는 사람의 말. 본문(why 가 아닌 필드)에 전문 용어 · 한자 · 숫자 원소
 * 개수가 없고, 날짜는 그 ref 의 엔진 날짜(calendarModel 의 dates)만 쓴다. why 필드만 행성 이름 ·
 * 각도 이름을 쉬운 설명과 함께 쓴다.
 */
import type { Area, Palace } from './areas'
import {
  AREA_EMPHASIS,
  AREA_PLAIN,
  calClock,
  calDate,
  isMoonGuess,
  skySpreadOf,
  type Bi,
  type CalCall,
  type CalDay,
  type CalLang,
  type CalSajuTouch,
  type CalSkyPoint,
  type CalStretch,
  type DayMasterImage,
  type YearCalendar,
} from './calendarModel'
import type { YearCalendarText } from './reportSchema'

const bi = (ko: string, en: string): Bi => ({ ko, en })

// ── 한국어 조사 ──

/** 마지막 글자에 받침이 있으면 a, 없으면 b(한글이 아니면 a). */
export function josa(word: string, a: string, b: string): string {
  const ch = word.trim().slice(-1)
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return a
  return code % 28 ? a : b
}

// ── 낱말 표 ──

const AREA_TITLE: Record<Area, Bi> = {
  you: bi('나를 보여 주는 법', 'How you come across'),
  people: bi('가까운 사람들', 'Your people'),
  work: bi('일', 'Your work'),
  home: bi('집과 가족', 'Home and family'),
  making: bi('생각과 만들기', 'Your ideas'),
}
const AREA_DO: Record<Area, Bi> = {
  you: bi(
    '어떻게 보이고 싶은지 한 문장으로 적어 보세요.',
    'Write one sentence about how you want to come across.'
  ),
  people: bi(
    '가까워지고 싶은 한 사람에게 먼저 연락해 보세요.',
    'Reach out to one person you want closer.'
  ),
  work: bi(
    '일 하나를 끝내고 누군가에게 보여 주세요.',
    'Finish one piece of work and show it to someone.'
  ),
  home: bi(
    '집 한구석을 정리하고 그대로 두어 보세요.',
    'Tidy one corner of your home and keep it that way.'
  ),
  making: bi('생각 하나를 거친 초안으로 시작해 보세요.', 'Start the rough version of one idea.'),
}
/** 달마다 해 볼 것 — 같은 영역이 몇 달 이어지면 다음 줄로 돌려 쓴다(같은 말 반복 없음). */
const AREA_TRY: Record<Area, Bi[]> = {
  you: [
    bi(
      '정해 둔 한 문장을 누군가에게 소리 내어 말해 보세요.',
      'Say your one sentence out loud to someone.'
    ),
    bi(
      '나답다고 느낀 순간 하나를 적어 두세요.',
      'Write down one moment you felt most like yourself.'
    ),
  ],
  people: [
    bi('미뤄 둔 메시지 하나를 보내 보세요.', "Send one message you've been putting off."),
    bi(
      '가까운 사람 한 명과 얼굴 보고 이야기할 시간을 잡아 보세요.',
      'Set a time to talk face to face with someone close.'
    ),
    bi(
      '고마운 사람 한 명에게 고맙다고 말해 보세요.',
      'Tell one person why you are glad they are around.'
    ),
  ],
  work: [
    bi('일 하나를 골라 이번 달 안에 끝내 보세요.', 'Pick one task and finish it this month.'),
    bi(
      '이번 달 일에서 잘된 것 하나를 적어 두세요.',
      'Write down one thing that went well at work this month.'
    ),
  ],
  home: [
    bi('저녁 하루를 집을 위해 써 보세요.', 'Spend one evening on your home.'),
    bi(
      '집에서 미뤄 둔 작은 일 하나를 끝내 보세요.',
      'Finish one small job at home you keep putting off.'
    ),
  ],
  making: [
    bi('생각 하나를 거칠게라도 만들어 보세요.', 'Make a rough version of one idea.'),
    bi('거친 생각 하나를 누군가에게 보여 주세요.', 'Show one rough idea to someone.'),
  ],
}
const KEEP_TRY: Bi[] = [
  bi('계속하고 싶은 일 하나를 적어 보세요.', 'Write down one thing you want to keep doing.'),
  bi('계획 없는 저녁 하루를 나에게 줘 보세요.', 'Give yourself one evening with nothing planned.'),
  bi(
    '이번 달을 돌아보며 한 줄을 적어 보세요.',
    'Look back at the month and write one line about it.'
  ),
]
const CALL_TRY: Bi[] = [
  bi('다음 해로 가져갈 생각 하나를 적어 보세요.', 'Write down one idea to carry forward.'),
  bi(
    '가져갈 일 하나를 골라 한 시간을 써 보세요.',
    'Pick one thing to carry forward and give it an hour.'
  ),
]
const QUIET_LINE: Bi[] = [
  bi(
    '이달은 두 읽기가 만나지 않아요. 내 속도로 가요.',
    "The two readings don't meet this month. Keep your own pace."
  ),
  bi(
    '이달은 함께 가리키는 주가 없어요. 내 속도가 곧 계획이에요.',
    'No shared weeks this month. Your own pace is the plan.'
  ),
  bi(
    '이달은 사주와 내 별이 각자의 길을 가요.',
    'Saju and your stars go their own ways this month.'
  ),
]
const AREA_THEME: Record<Area, Bi> = {
  you: bi('나 자신', 'personal'),
  people: bi('사람', 'people'),
  work: bi('일', 'work'),
  home: bi('집과 가족', 'home and family'),
  making: bi('생각과 만들기', 'ideas'),
}
const CHIP: Record<Area, Bi> = {
  you: bi('나서기', 'Show up'),
  people: bi('다가가기', 'Reach out'),
  work: bi('끝내기', 'Finish'),
  home: bi('돌보기', 'Tend home'),
  making: bi('만들기', 'Make'),
}
const MONTH_FULL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const COUNT_EN = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const countEn = (n: number) => COUNT_EN[n] ?? String(n)
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const PALACE_PLAIN: Record<Palace, Bi> = {
  dayStem: bi('나를 나타내는 글자', 'the character that stands for you'),
  dayBranch: bi('태어난 날 자리의 아래 글자', 'the base of your day column'),
  month: bi('태어난 달의 자리', 'your month column'),
  hour: bi('태어난 시의 자리', 'your hour column'),
  year: bi('태어난 해의 자리', 'your year column'),
}
const TOUCH_VERB: Record<CalSajuTouch['texture'], Bi> = {
  pullsTogether: bi('손을 잡아요', 'bonds with'),
  rubs: bi('부딪쳐요', 'rubs against'),
  lighter: bi('가볍게 닿아요', 'lightly touches'),
}
const BODY_THEME: Record<string, Bi> = {
  Sun: bi('나 자신', 'self'),
  Moon: bi('마음', 'feelings'),
  Mercury: bi('생각과 말', 'thinking and talking'),
  Venus: bi('사랑과 좋아함', 'love and liking'),
  Mars: bi('추진력', 'drive'),
  Jupiter: bi('성장', 'growth'),
  Saturn: bi('구조', 'structure'),
  Uranus: bi('변화', 'change'),
  Neptune: bi('꿈', 'dreams'),
  Pluto: bi('깊은 변화', 'deep change'),
}
const BODY_KO: Record<string, string> = {
  Sun: '태양',
  Moon: '달',
  Mercury: '수성',
  Venus: '금성',
  Mars: '화성',
  Jupiter: '목성',
  Saturn: '토성',
  Uranus: '천왕성',
  Neptune: '해왕성',
  Pluto: '명왕성',
}
const TARGET_PLAIN: Record<string, Bi> = {
  Ascendant: bi(
    '상승궁(첫인상의 자리)',
    'rising sign, the part of your chart about first impressions'
  ),
  MC: bi('차트 꼭대기(일의 자리)', 'career point at the top of your chart'),
  'True Node': bi('노드', 'lunar node'),
}
const ASPECT_PLAIN: Record<string, Bi> = {
  conjunction: bi('바로 겹쳐요', 'sits right on'),
  opposition: bi('마주 서요', 'faces'),
  trine: bi('편한 각도를 이뤄요', 'makes an easy angle to'),
  sextile: bi('부드러운 각도를 이뤄요', 'makes a friendly angle to'),
  square: bi('팽팽한 각도를 이뤄요', 'makes a tense angle to'),
}
const IMAGE: Record<DayMasterImage, { ko: string; en: string; a: string; line: Bi }> = {
  tree: {
    ko: '큰 나무',
    en: 'Tall tree',
    a: 'a tall tree',
    line: bi('곧게 위로 자라는 것.', 'Something that grows straight up.'),
  },
  vine: {
    ko: '덩굴',
    en: 'Vine',
    a: 'a vine',
    line: bi('붙잡으며 자라는 것.', 'Something that grows by holding on.'),
  },
  sun: {
    ko: '해',
    en: 'Sun',
    a: 'the sun',
    line: bi('모두를 데우는 빛.', 'A light that warms everyone.'),
  },
  candle: {
    ko: '촛불',
    en: 'Candle',
    a: 'a candle',
    line: bi('작고 꾸준한 불꽃.', 'A small, steady flame.'),
  },
  mountain: {
    ko: '산',
    en: 'Mountain',
    a: 'a mountain',
    line: bi('다른 이가 기대는 든든한 것.', 'Something steady that others lean on.'),
  },
  field: {
    ko: '들판',
    en: 'Field',
    a: 'a field',
    line: bi('무언가 자랄 수 있는 땅.', 'Ground where things can grow.'),
  },
  blade: {
    ko: '칼',
    en: 'Blade',
    a: 'a blade',
    line: bi('날카롭고 정확한 것.', 'Something sharp and exact.'),
  },
  gem: {
    ko: '보석',
    en: 'Gem',
    a: 'a gem',
    line: bi('작지만 빛을 잡는 것.', 'Something small that catches light.'),
  },
  river: {
    ko: '강',
    en: 'River',
    a: 'a river',
    line: bi('멈추지 않고 흐르는 것.', 'Something that keeps moving.'),
  },
  rain: {
    ko: '비',
    en: 'Rain',
    a: 'rain',
    line: bi('조용히 어디에나 닿는 것.', 'Something quiet that reaches everywhere.'),
  },
}
const SKY_IMAGE: Record<string, Bi> = {
  fire: bi('불', 'fire'),
  earth: bi('돌', 'stone'),
  air: bi('바람', 'wind'),
  water: bi('물', 'water'),
}
const ELEMENT_PLAIN: Record<string, Bi> = {
  wood: bi('나무', 'wood'),
  fire: bi('불', 'fire'),
  earth: bi('흙', 'earth'),
  metal: bi('쇠', 'metal'),
  water: bi('물', 'water'),
  air: bi('공기', 'air'),
}
const ECHO: Record<string, Bi> = {
  year: bi('해', 'year'),
  month: bi('달', 'month'),
  day: bi('날', 'day'),
  time: bi('시', 'hour'),
}
const ORDINAL_EN = [
  '',
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
  '11th',
  '12th',
]

// ── 조각 ──

const pick = (b: Bi, lang: CalLang) => b[lang]
const dt = (cal: YearCalendar, d: string, lang: CalLang) => calDate(d, lang, cal.targetYear)
const joinEn = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`

function stretchTitle(cal: YearCalendar, s: CalStretch, lang: CalLang): string {
  const base = AREA_TITLE[s.area]
  const repeats = cal.stretches.filter((x) => x.area === s.area).length > 1
  if (!repeats) return pick(base, lang)
  const m = Number(s.anchor.slice(5, 7))
  return lang === 'ko' ? `${m}월의 ${base.ko}` : `${base.en} in ${MONTH_FULL_EN[m - 1]}`
}

function stretchLine(s: CalStretch, lang: CalLang): string {
  const p = AREA_PLAIN[s.area]
  if (isMoonGuess(s.sky))
    return lang === 'ko'
      ? `둘 다 ${p.ko}에 닿을 수 있지만, 출생 시각이 없어서 "아마도"예요.`
      : `Both may land on ${p.en}, but without a birth time this one is a maybe.`
  if (lang === 'ko') {
    if (s.tone === 'clear')
      return `두 읽기가 ${p.ko}${josa(p.ko, '을', '를')} 같은 쪽으로 가리켜요.`
    return s.sameTexture === false
      ? `둘 다 ${p.ko}에 닿지만, 서로 다른 쪽으로 당겨요.`
      : `둘 다 ${p.ko}에 닿지만, 저마다의 방식으로 닿아요.`
  }
  if (s.tone === 'clear') return `Both readings point at ${p.en} here.`
  return s.sameTexture === false
    ? `Both land on ${p.en}, but they pull in different directions.`
    : `Both land on ${p.en}, each in its own way.`
}

function stretchDo(cal: YearCalendar, s: CalStretch, lang: CalLang): string {
  const a = AREA_DO[s.area]
  if (isMoonGuess(s.sky))
    return lang === 'ko'
      ? `${a.ko} ${dt(cal, s.anchor, 'ko')} 무렵을 연필로 적어 두세요.`
      : `${a.en} Pencil in ${dt(cal, s.anchor, 'en')}.`
  // 출생 시각을 몰라 대강인 정점(빠른 점) — 하루가 아니라 그 앞뒤 몇 주를 적게 한다.
  if (skySpreadOf(s.sky) === 'weeks')
    return lang === 'ko'
      ? `${a.ko} ${dt(cal, s.anchor, 'ko')} 앞뒤 몇 주에 동그라미를 쳐 두세요.`
      : `${a.en} Circle the weeks around ${dt(cal, s.anchor, 'en')}.`
  return lang === 'ko'
    ? `${a.ko} ${dt(cal, s.anchor, 'ko')}에 동그라미를 쳐 두세요.`
    : `${a.en} Circle ${dt(cal, s.anchor, 'en')}.`
}

function sajuWhy(monthName: Bi, touches: CalSajuTouch[], lang: CalLang): string {
  const seen = new Set<Palace>()
  const ts = touches
    .filter((t) => (seen.has(t.palace) ? false : (seen.add(t.palace), true)))
    .slice(0, 2)
  if (!ts.length)
    return lang === 'ko'
      ? `사주로는 ${monthName.ko} 달이에요.`
      : `In saju this is the ${monthName.en} month.`
  const verb = TOUCH_VERB[ts[0].texture]
  if (lang === 'ko') {
    const who = ts.map((t) => PALACE_PLAIN[t.palace].ko).join(', ')
    return `사주의 ${monthName.ko} 달이 ${who}${josa(who, '과', '와')} ${verb.ko}.`
  }
  return `The ${monthName.en} saju month ${verb.en} ${joinEn(ts.map((t) => PALACE_PLAIN[t.palace].en))}.`
}

/** 출생 시각 미상 점의 날짜가 얼마나 움직이는지 — 점마다 다르게(skySpreadOf). */
function spreadNote(p: CalSkyPoint, tgt: Bi, lang: CalLang): string {
  const spread = skySpreadOf(p)
  if (!spread) return ''
  if (spread === 'eclipseContact')
    return lang === 'ko'
      ? ` 식 날짜는 정해져 있지만, 내 ${tgt.ko}에 얼마나 가까이 닿는지는 출생 시각에 달려 있어요.`
      : ` The eclipse date is fixed. How closely it touches your ${tgt.en} depends on your birth time.`
  if (spread === 'moon')
    return lang === 'ko'
      ? ' 출생 시각 없이는 달의 자리를 대강만 알아서, 날짜가 몇 주에서 몇 달까지 움직일 수 있어요.'
      : ' Without a birth time we only know your Moon roughly, so the date could move by weeks or months.'
  return lang === 'ko'
    ? ' 출생 시각이 없어서 날짜가 한 주 이상 앞뒤로 움직일 수 있어요.'
    : ' Without a birth time the date can move a week or more either way.'
}

function skyWhy(p: CalSkyPoint | null, lang: CalLang): string {
  if (!p)
    return lang === 'ko'
      ? '별 쪽에서도 이 삶의 쪽이 바빠요.'
      : 'Your stars are busy with this part of life too.'
  const asp = ASPECT_PLAIN[p.aspect] ?? bi('닿아요', 'touches')
  const tgt = TARGET_PLAIN[p.target] ?? bi(BODY_KO[p.target] ?? p.target, p.target)
  const approx = spreadNote(p, tgt, lang)
  if (p.kind === 'eclipse')
    return lang === 'ko'
      ? `식이 내 ${tgt.ko}에 ${asp.ko}.${approx}`
      : `An eclipse ${asp.en} your ${tgt.en}.${approx}`
  const theme = BODY_THEME[p.body]
  if (lang === 'ko') {
    const body = BODY_KO[p.body] ?? p.body
    return `${body}${theme ? `(${theme.ko}의 행성)이` : josa(body, '이', '가')} 내 ${tgt.ko}에 ${asp.ko}.${approx}`
  }
  const body = theme
    ? `${p.body}, the planet of ${theme.en},`
    : p.body === 'True Node'
      ? 'The lunar node'
      : p.body
  return `${body} ${asp.en} your ${tgt.en}.${approx}`
}

const CALL_KIND: Record<CalCall['kind'], Bi> = {
  skyQuiet: bi('사주는 바쁘고 별은 조용해요', 'saju is busy while your stars are quiet'),
  sajuCalm: bi('사주는 잔잔하고 별은 바빠요', 'saju is calm while your stars are busy'),
  split: bi('두 읽기가 서로 다른 쪽을 가리켜요', 'they point at different parts of life'),
}

// ── 필드 ──

export function templateHeadline(cal: YearCalendar, lang: CalLang): string {
  const top = cal.areas[0]
  if (!top)
    return lang === 'ko' ? '사주와 별을 *한 달력*에.' : 'Saju and your stars on *one calendar*.'
  const w = AREA_EMPHASIS[top.area]
  if (lang === 'ko')
    return top.allClear
      ? `사주와 별이 가장 같은 쪽을 가리키는 곳은 *${w.ko}*${josa(w.ko, '이에요', '예요')}.`
      : `사주와 별이 가장 자주 만나는 곳은 *${w.ko}*${josa(w.ko, '이에요', '예요')}.`
  return top.allClear
    ? `Saju and your stars agree most on *${w.en}*.`
    : `Saju and your stars meet most on *${w.en}*.`
}

export function templateSentences(cal: YearCalendar, lang: CalLang): string[] {
  const n = cal.stretches.length
  const first = cal.stretches[0]
  const last = cal.stretches[n - 1]
  const c = cal.counts
  const ko = lang === 'ko'
  const s1 = !n
    ? ko
      ? '올해는 사주와 별이 같은 삶의 쪽에 함께 닿는 때가 없어요.'
      : 'This year your saju and your stars never land on the same part of life at once.'
    : ko
      ? `사주와 별은 ${dt(cal, first.from, 'ko')}부터 ${dt(cal, last.to, 'ko')}까지 ${n}번 만나요.`
      : `Your saju and your stars meet ${n === 1 ? 'once' : `${countEn(n)} times`} between ${dt(cal, first.from, 'en')} and ${dt(cal, last.to, 'en')}.`
  const s2 = !n
    ? ko
      ? '그래서 이 달력은 둘을 따로 보여 줘요.'
      : 'So this calendar shows each one on its own.'
    : c.clear
      ? ko
        ? `그중 ${c.clear}번은 두 읽기가 같은 쪽을 가리켜요.`
        : `${cap1(countEn(c.clear))} of them ${c.clear === 1 ? 'is' : 'are'} clear: both point the same way.`
      : ko
        ? '만날 때마다 둘은 서로 다른 쪽으로 당겨요.'
        : 'Each time they meet, they pull in different directions.'
  const s3 = c.calls
    ? ko
      ? `${c.calls}번은 한쪽만 바빠서, 그때의 속도는 내가 정해요.`
      : `${cap1(countEn(c.calls))} ${c.calls === 1 ? 'stretch is' : 'stretches are'} busy on one side only, so the pace there is your call.`
    : ko
      ? '그 사이의 시간은 내 속도로 가면 돼요.'
      : 'Between the stretches, set your own pace.'
  return [s1, s2, s3]
}

/** 서명 이름(그림 한 줄) — 엔진 것. 미리보기 · 리포트 · 공유 카드가 모두 이것을 쓴다. */
export function signatureLabel(cal: YearCalendar, lang: CalLang): string {
  const sg = cal.signature
  const img = sg.saju.dayMaster.image ? IMAGE[sg.saju.dayMaster.image] : null
  const skyDom = sg.sky?.dominant ?? null
  const ko = lang === 'ko'
  return img
    ? skyDom
      ? ko
        ? `${SKY_IMAGE[skyDom].ko} 위의 ${img.ko}`
        : `${img.en} over ${SKY_IMAGE[skyDom].en}`
      : ko
        ? img.ko
        : img.en
    : ko
      ? '두 개의 시계'
      : 'Two clocks'
}

export function templateSignature(cal: YearCalendar, lang: CalLang): YearCalendarText['signature'] {
  const sg = cal.signature
  const img = sg.saju.dayMaster.image ? IMAGE[sg.saju.dayMaster.image] : null
  const skyDom = sg.sky?.dominant ?? null
  const sajuDom = sg.saju.dominant
  const ko = lang === 'ko'
  const label = signatureLabel(cal, lang)
  const parts: string[] = []
  if (sg.shared)
    parts.push(
      ko
        ? `사주도 출생 차트도 주로 ${ELEMENT_PLAIN[sg.shared].ko}${josa(ELEMENT_PLAIN[sg.shared].ko, '이에요', '예요')}.`
        : `Your saju and your birth chart are both mostly ${ELEMENT_PLAIN[sg.shared].en}.`
    )
  else {
    if (sajuDom)
      parts.push(
        ko
          ? `사주는 주로 ${ELEMENT_PLAIN[sajuDom].ko}${josa(ELEMENT_PLAIN[sajuDom].ko, '이에요', '예요')}.`
          : `Your saju is mostly ${ELEMENT_PLAIN[sajuDom].en}.`
      )
    if (skyDom)
      parts.push(
        ko
          ? `출생 차트는 주로 ${ELEMENT_PLAIN[skyDom].ko}${josa(ELEMENT_PLAIN[skyDom].ko, '이에요', '예요')}.`
          : `Your birth chart is mostly ${ELEMENT_PLAIN[skyDom].en}.`
      )
  }
  if (img) parts.push(img.line[lang])
  const line = parts.join(' ') || (ko ? '두 시계로 읽은 나.' : 'You, read by two clocks.')

  const why: string[] = []
  const dm = sg.saju.dayMaster
  if (sajuDom)
    why.push(
      ko
        ? `사주: 태어난 글자 ${sg.saju.total}개 중 ${sg.saju.counts[sajuDom]}개가 ${ELEMENT_PLAIN[sajuDom].ko}${josa(ELEMENT_PLAIN[sajuDom].ko, '이에요', '예요')}.`
        : `Saju: ${sg.saju.counts[sajuDom]} of your ${sg.saju.total} birth characters are ${ELEMENT_PLAIN[sajuDom].en}.`
    )
  if (dm.element && img)
    why.push(
      ko
        ? `나를 나타내는 글자는 ${dm.yinYang === 'yin' ? '음' : '양'}의 ${ELEMENT_PLAIN[dm.element].ko}, ${img.ko} 같은 글자예요.`
        : `The one that stands for you is ${dm.yinYang ?? ''} ${ELEMENT_PLAIN[dm.element].en}, like ${img.a}.`.replace(
            '  ',
            ' '
          )
    )
  if (sg.sky && skyDom)
    why.push(
      ko
        ? `출생 차트: 주요 점 ${sg.sky.total}개 중 ${sg.sky.counts[skyDom]}개가 ${ELEMENT_PLAIN[skyDom].ko}의 별자리에 있어요.`
        : `Birth chart: ${sg.sky.counts[skyDom]} of its ${sg.sky.total} main points sit in ${ELEMENT_PLAIN[skyDom].en} signs.`
    )
  const out: YearCalendarText['signature'] = {
    label,
    line,
    why:
      why.join(' ') ||
      (ko
        ? '사주와 출생 차트를 함께 읽었어요.'
        : 'Read from your saju and your birth chart together.'),
  }
  if (sg.yearEcho)
    out.extra = ko
      ? `하나 더: ${cal.targetYear}년의 두 글자가 내가 태어난 ${ECHO[sg.yearEcho].ko}의 두 글자와 같아요.`
      : `One more match: ${cal.targetYear}'s two saju characters are the same two as your birth ${ECHO[sg.yearEcho].en}'s.`
  return out
}

export function templateStretch(
  cal: YearCalendar,
  s: CalStretch,
  lang: CalLang
): YearCalendarText['stretches'][number] {
  return {
    ref: s.ref,
    title: stretchTitle(cal, s, lang),
    line: stretchLine(s, lang),
    do: stretchDo(cal, s, lang),
    whySaju: sajuWhy(s.sajuMonth.name, s.sajuTouches, lang),
    whySky: skyWhy(s.sky, lang),
  }
}

export function templateYourCall(
  cal: YearCalendar,
  lang: CalLang
): NonNullable<YearCalendarText['yourCall']> | null {
  const calls = cal.calls
  if (!calls.length) return null
  const ko = lang === 'ko'
  const kinds = [...new Set(calls.map((c) => c.kind))]
  const phrase = kinds.map((k) => CALL_KIND[k][lang])
  const names = [...new Set(calls.map((c) => c.sajuMonth.name[lang]))]
  const withSky = calls.find((c) => c.sky)
  return {
    title: ko ? '내가 정하는 때' : 'Your call',
    line: ko
      ? `이 ${calls.length}번의 시기에는 두 읽기가 만나지 않아요. ${phrase.join(', 또는 ')}. 양쪽에서 미는 힘이 없으니 속도는 내가 정해요.`
      : `In ${calls.length === 1 ? 'this stretch' : `these ${countEn(calls.length)} stretches`} saju and your stars don't meet: ${phrase.join(', or ')}. Nothing pushes from both sides, so you set the pace.`,
    do: ko
      ? '이어 갈 일 하나를 골라 내 속도로 해 보세요.'
      : 'Pick one thing to carry forward, and set your own pace.',
    whySaju: ko
      ? `사주로는 ${names.join(', ')} 달이에요.`
      : `In saju these weeks are the ${joinEn(names)} ${names.length === 1 ? 'month' : 'months'}.`,
    whySky: withSky
      ? skyWhy(withSky.sky, lang)
      : ko
        ? '이 몇 주에는 내 차트에 닿는 하늘의 정점이 없어요.'
        : 'None of your personal sky moments peaks in these weeks.',
  }
}

export function templateCarry(cal: YearCalendar, lang: CalLang): YearCalendarText['carry'] {
  const chips: Array<{ label: string; refs: string[]; area: Area }> = []
  for (const ref of cal.top3) {
    const s = cal.stretches.find((x) => x.ref === ref)
    if (!s) continue
    const have = chips.find((c) => c.area === s.area)
    if (have) have.refs.push(ref)
    else chips.push({ label: CHIP[s.area][lang], refs: [ref], area: s.area })
  }
  if (!chips.length) return { line: lang === 'ko' ? '내 속도로.' : 'Set your own pace.', chips: [] }
  const line =
    lang === 'ko'
      ? `${chips.map((c) => c.label).join(', ')}.`
      : chips.map((c) => `${c.label}.`).join(' ')
  return { line, chips: chips.map(({ label, refs }) => ({ label, refs })) }
}

function dayTitle(cal: YearCalendar, d: CalDay, lang: CalLang): string {
  const ko = lang === 'ko'
  switch (d.kind) {
    case 'new':
      return ko ? '사주의 새해' : 'Your Korean new year'
    case 'lunarNewYear':
      return ko ? '음력설' : 'Lunar New Year'
    case 'birthday':
      return ko ? '생일' : 'Your birthday'
    case 'end':
      return ko ? '다시, 새해' : 'The year turns again'
    case 'eclipse':
      return d.eclipse?.type === 'solar'
        ? ko
          ? '일식'
          : 'Solar eclipse'
        : ko
          ? '월식'
          : 'Lunar eclipse'
    case 'peak': {
      const s = cal.stretches.find((x) => x.peakRef === d.ref)
      if (s) return stretchTitle(cal, s, lang)
      return ko ? '정점' : 'A peak'
    }
    default:
      return ko ? '나만의 하늘의 순간' : 'A sky moment of your own'
  }
}

/** 날 글 옵션 — weeks: /2027 무료 미리보기의 영어는 'stretch' 대신 'key weeks'(성장 계획 #6). */
export interface DayTextOpts {
  weeks?: boolean
}

function dayLine(cal: YearCalendar, d: CalDay, lang: CalLang, opts: DayTextOpts = {}): string {
  const ko = lang === 'ko'
  const wk = !!opts.weeks
  const y = cal.year
  switch (d.kind) {
    case 'new': {
      const k = d.koreaDate
        ? ko
          ? ` 한국은 이미 ${dt(cal, d.koreaDate, 'ko')}이에요.`
          : ` In Korea it's already ${dt(cal, d.koreaDate, 'en')}.`
        : ''
      return ko
        ? `${calClock(d.time ?? '00:00', 'ko')}에 사주의 해가 ${y.pillar.name.ko}의 해로 바뀌어요.${k}`
        : `The saju year turns to the ${y.pillar.name.en} at ${calClock(d.time ?? '00:00', 'en')}.${k}`
    }
    case 'end':
      return ko
        ? `${dt(cal, d.date, 'ko')} ${calClock(d.time ?? '00:00', 'ko')}, 사주의 해가 ${y.next.name.ko}의 해로 바뀌어요.`
        : `On ${dt(cal, d.date, 'en')}, the saju year turns to the ${y.next.name.en} at ${calClock(d.time ?? '00:00', 'en')}.`
    case 'lunarNewYear': {
      const also = d.alsoDate && d.alsoDate !== d.date ? d.alsoDate : null
      return ko
        ? `미국 달력 대부분의 음력설이에요.${also ? ` 한국의 설날은 ${dt(cal, also, 'ko')}이에요.` : ''}`
        : `Lunar New Year on most US calendars.${also ? ` Korea's Seollal is ${dt(cal, also, 'en')}.` : ''}`
    }
    case 'birthday':
      return d.profection
        ? ko
          ? `오늘부터 점성술은 내 한 해에 ${AREA_THEME[d.profection.area].ko}의 주제를 줘요.`
          : `From today, astrology gives your year a ${AREA_THEME[d.profection.area].en} theme.`
        : ko
          ? '점성술의 새 한 해가 오늘 시작돼요.'
          : 'Your new year in astrology starts today.'
    case 'peak': {
      const p = d.area ? AREA_PLAIN[d.area] : null
      if (!p)
        return ko
          ? '구간의 정점이에요.'
          : wk
            ? 'The peak of these key weeks.'
            : 'The peak of a stretch.'
      if (d.around)
        return ko
          ? `이맘때 ${p.ko}의 구간이 가장 진해요.`
          : wk
            ? `Around today, your key weeks for ${p.en} peak.`
            : `Around today, the stretch for ${p.en} peaks.`
      if (d.tone === 'clear')
        return ko
          ? `${p.ko}에 대해 두 읽기가 같은 쪽을 가리키는 구간의 정점이에요.`
          : wk
            ? `The peak of your clear weeks for ${p.en}.`
            : `The peak of a clear stretch for ${p.en}.`
      return ko
        ? `${p.ko}의 섞인 구간의 정점이에요.`
        : wk
          ? `The peak of your mixed weeks for ${p.en}.`
          : `The peak of a mixed stretch for ${p.en}.`
    }
    case 'eclipse': {
      const solar = d.eclipse?.type === 'solar'
      if (d.eclipse?.personal)
        return ko
          ? `${solar ? '일식' : '월식'}이 내 차트에 닿아요. 무엇이 떠오르는지 지켜보세요.`
          : `A ${solar ? 'solar' : 'lunar'} eclipse lands on your chart. Notice what comes up.`
      return ko
        ? `모두가 함께 보는 ${solar ? '일식' : '월식'}이에요. 내 차트에는 닿지 않아요.`
        : `A ${solar ? 'solar' : 'lunar'} eclipse that everyone shares. It doesn't touch your chart.`
    }
    default: {
      const p = d.area ? AREA_PLAIN[d.area] : null
      return p
        ? ko
          ? `${p.ko}의 구간 안에 있는 하늘의 한 순간이에요.`
          : wk
            ? `A sky moment inside your key weeks for ${p.en}.`
            : `A sky moment inside the stretch for ${p.en}.`
        : ko
          ? '구간 사이에 있는 나만의 하늘의 순간이에요.'
          : wk
            ? 'A sky moment of your own, between your key weeks.'
            : 'A sky moment of your own, between the stretches.'
    }
  }
}

function dayWhy(cal: YearCalendar, d: CalDay, lang: CalLang): { whySaju: string; whySky: string } {
  const ko = lang === 'ko'
  switch (d.kind) {
    case 'new':
      return {
        whySaju: ko
          ? '사주는 새해를 양력 1월이 아니라 입춘, 옛 해 달력의 봄 첫날에 시작해요.'
          : "Saju starts its year at Ipchun, the first day of spring on the old Sun calendar, not on New Year's Day.",
        whySky: ko
          ? '입춘은 태양이 물병자리 15°에 닿는 순간이에요.'
          : 'Ipchun is the moment the Sun reaches 15° Aquarius.',
      }
    case 'end':
      return {
        whySaju: ko
          ? '입춘이 돌아와 사주의 한 해가 끝나고 다음 해가 시작돼요.'
          : 'Ipchun comes back: the saju year ends and the next one begins.',
        whySky: ko ? '태양이 다시 물병자리 15°에 닿아요.' : 'The Sun reaches 15° Aquarius again.',
      }
    case 'lunarNewYear':
      return {
        whySaju: ko
          ? '음력설은 달을, 사주의 해는 해를 따라서 둘은 다른 날에 와요.'
          : 'Lunar New Year follows the Moon and the saju year follows the Sun, so they land on different days.',
        whySky: ko
          ? '음력의 한 해를 여는 초승달이에요.'
          : 'It is the new moon that starts the lunar year.',
      }
    case 'birthday': {
      const sr = cal.clocks.solarReturn
      const ret = sr
        ? ko
          ? ` 태양이 ${calClock(sr.time, 'ko')}에 태어날 때 자리로 돌아와요.`
          : ` The Sun returns to its birth spot at ${calClock(sr.time, 'en')}.`
        : ''
      return {
        whySaju: ko
          ? '사주는 생일을 이렇게 세지 않아요.'
          : "Saju doesn't count birthdays this way.",
        whySky: d.profection
          ? ko
            ? `옛 점성술(프로펙션)은 나이마다 하우스 하나를 줘요. 올해는 ${d.profection.house}하우스예요.${ret}`
            : `An old astrology method (profection) gives each year of life one house. This year's is the ${ORDINAL_EN[d.profection.house] ?? d.profection.house} house.${ret}`
          : ko
            ? `생일에 태양이 태어날 때 자리로 돌아와요.${ret}`
            : `On your birthday the Sun returns to the spot it held when you were born.${ret}`,
      }
    }
    default: {
      const s = cal.stretches.find((x) => x.peakRef === d.ref)
      const whySaju = s
        ? sajuWhy(s.sajuMonth.name, s.sajuTouches, lang)
        : d.sajuMonth
          ? ko
            ? `사주로는 ${d.sajuMonth.name.ko} 달이에요.`
            : `In saju this is the ${d.sajuMonth.name.en} month.`
          : ko
            ? '사주로는 조용한 날이에요.'
            : 'Saju is quiet on this day.'
      const whySky = d.sky.length
        ? skyWhy(d.sky[0], lang) +
          (d.kind === 'peak' ? (ko ? ' 오늘 가장 가까워요.' : ' It is closest today.') : '')
        : d.eclipse
          ? ko
            ? '모두가 함께 보는 식이에요.'
            : 'An eclipse everyone shares.'
          : skyWhy(null, lang)
      return { whySaju, whySky }
    }
  }
}

export function templateDay(
  cal: YearCalendar,
  d: CalDay,
  lang: CalLang,
  opts: DayTextOpts = {}
): YearCalendarText['days'][number] {
  return {
    ref: d.ref,
    title: dayTitle(cal, d, lang),
    line: dayLine(cal, d, lang, opts),
    ...dayWhy(cal, d, lang),
  }
}

/** 글 크기 — 영어는 낱말 수, 한국어는 공백을 뺀 글자 수. 검사(validate.ts)와 같은 잣대. */
export function textSize(s: string, lang: CalLang): number {
  const t = s.replace(/\*/g, '').trim()
  return lang === 'ko' ? t.replace(/\s+/g, '').length : t.split(/\s+/).filter(Boolean).length
}

export function templateMonth(
  cal: YearCalendar,
  key: string,
  lang: CalLang
): { line: string; try: string } {
  const ko = lang === 'ko'
  const m = cal.months.find((x) => x.key === key)
  const first = `${key}-01`
  const last = m ? m.days[m.days.length - 1].date : `${key}-28`
  const inMonth = (d: string) => d >= first && d <= last
  const ip = cal.clocks.ipchun.date
  const nx = cal.clocks.nextIpchun.date
  // [날짜, 글] — 달 안의 일을 날짜 순으로(끝나는 것과 시작하는 것이 뒤집혀 읽히지 않게).
  const parts: Array<[string, string]> = []
  if (last < ip)
    parts.push([
      first,
      ko
        ? `지난해의 ${cal.year.previous.name.ko}${josa(cal.year.previous.name.ko, '이', '가')} 사주에서는 ${dt(cal, ip, 'ko')}까지 이어져요.`
        : `Last year's ${cal.year.previous.name.en} still runs in saju until ${dt(cal, ip, 'en')}.`,
    ])
  if (inMonth(ip))
    parts.push([
      ip,
      ko
        ? `사주의 새해는 ${dt(cal, ip, 'ko')}이에요.`
        : `Your saju new year is ${dt(cal, ip, 'en')}.`,
    ])
  if (inMonth(nx))
    parts.push([
      nx,
      ko
        ? `다음 사주의 해는 ${dt(cal, nx, 'ko')}에 시작돼요.`
        : `The next saju year starts ${dt(cal, nx, 'en')}.`,
    ])
  for (const s of cal.stretches.filter((x) => x.from < first && x.to >= first))
    parts.push(
      s.to <= last
        ? [
            s.to,
            ko
              ? `${AREA_PLAIN[s.area].ko}의 구간은 ${dt(cal, s.to, 'ko')}에 끝나요.`
              : `The stretch for ${AREA_PLAIN[s.area].en} ends ${dt(cal, s.to, 'en')}.`,
          ]
        : [
            first,
            ko
              ? `${AREA_PLAIN[s.area].ko}의 구간이 이달 내내 이어져요.`
              : `The stretch for ${AREA_PLAIN[s.area].en} runs all month.`,
          ]
    )
  for (const s of cal.stretches.filter((x) => inMonth(x.from)))
    parts.push([
      s.from,
      ko
        ? `${dt(cal, s.from, 'ko')}부터 ${AREA_PLAIN[s.area].ko}의 ${s.tone === 'clear' ? '또렷한' : '섞인'} 구간이에요.`
        : `From ${dt(cal, s.from, 'en')}, a ${s.tone} stretch for ${AREA_PLAIN[s.area].en}.`,
    ])
  for (const s of cal.calls.filter((x) => x.from < first && x.to >= first && x.to <= last))
    parts.push([
      s.to,
      ko
        ? `${dt(cal, s.to, 'ko')}까지는 속도를 내가 정해요.`
        : `The pace stays your call until ${dt(cal, s.to, 'en')}.`,
    ])
  for (const s of cal.calls.filter((x) => inMonth(x.from)))
    parts.push([
      s.from,
      ko
        ? `${dt(cal, s.from, 'ko')}부터는 속도를 내가 정해요.`
        : `From ${dt(cal, s.from, 'en')}, the pace is your call.`,
    ])
  const kind = monthTryKind(cal, key)
  const repeat = monthRepeat(cal, key, kind)
  if (!parts.length) parts.push([first, QUIET_LINE[repeat.quiet % QUIET_LINE.length][lang]])
  parts.sort((a, b) => a[0].localeCompare(b[0]))
  let line = ''
  for (const [, p] of parts) {
    const next = line ? `${line} ${p}` : p
    if (line && textSize(next, lang) > (ko ? 55 : 22)) break
    line = next
  }
  const variants =
    kind.kind === 'area'
      ? AREA_TRY[kind.area]
      : kind.kind === 'prev'
        ? [
            bi(
              '지난해에 두고 갈 것 하나를 적어 보세요.',
              'Write down one thing to leave with last year.'
            ),
          ]
        : kind.kind === 'call'
          ? CALL_TRY
          : KEEP_TRY
  const tryText = variants[repeat.same % variants.length][lang]
  return { line, try: tryText }
}

type MonthTryKind =
  | { kind: 'area'; area: Area }
  | { kind: 'prev' }
  | { kind: 'call' }
  | { kind: 'keep' }

/** 이달의 "해 볼 것" 종류 — 가장 오래 걸친 구간의 영역, 아니면 지난해 · your call · 그 밖. */
function monthTryKind(cal: YearCalendar, key: string): MonthTryKind {
  const m = cal.months.find((x) => x.key === key)
  const first = `${key}-01`
  const last = m ? m.days[m.days.length - 1].date : `${key}-28`
  const overlap = (s: { from: string; to: string }) =>
    Math.max(
      0,
      Math.min(Date.parse(s.to), Date.parse(last)) - Math.max(Date.parse(s.from), Date.parse(first))
    )
  const main = cal.stretches
    .filter((s) => s.from <= last && s.to >= first)
    .sort((a, b) => overlap(b) - overlap(a))[0]
  if (main) return { kind: 'area', area: main.area }
  if (last < cal.clocks.ipchun.date) return { kind: 'prev' }
  if (cal.calls.some((s) => s.from <= last && s.to >= first)) return { kind: 'call' }
  return { kind: 'keep' }
}

/** 앞선 달 중 같은 "해 볼 것" 종류 · 조용한 달의 수 — 돌려 쓸 줄을 고른다. */
function monthRepeat(
  cal: YearCalendar,
  key: string,
  kind: MonthTryKind
): { same: number; quiet: number } {
  let same = 0
  let quiet = 0
  for (const m of cal.months) {
    if (m.key >= key) break
    const k = monthTryKind(cal, m.key)
    if (k.kind === kind.kind && (k.kind !== 'area' || kind.kind !== 'area' || k.area === kind.area))
      same += 1
    if (k.kind === 'keep') quiet += 1
  }
  return { same, quiet }
}

export function templateClosing(lang: CalLang): string {
  return lang === 'ko'
    ? '이 달력을 가까이 두세요. 날짜는 내 출생 정보에서 왔고, 그 날들에 무엇을 할지는 내가 정해요.'
    : 'Keep this calendar close. The dates come from your birth data; what you do with them is up to you.'
}

export function templateShareLine(lang: CalLang): string {
  return lang === 'ko' ? '사주와 내 별을 한 달력에.' : 'Saju and my stars, on one calendar.'
}

/** 리포트 전체를 템플릿으로 — 모델 JSON 이 두 번 다 쓸 수 없을 때, 그리고 필드별 대체의 원본. */
export function templateYearCalendarText(cal: YearCalendar, lang: CalLang): YearCalendarText {
  return {
    headline: templateHeadline(cal, lang),
    sentences: templateSentences(cal, lang),
    signature: templateSignature(cal, lang),
    stretches: cal.stretches.map((s) => templateStretch(cal, s, lang)),
    yourCall: templateYourCall(cal, lang),
    carry: templateCarry(cal, lang),
    days: cal.days.map((d) => templateDay(cal, d, lang)),
    months: Object.fromEntries(cal.months.map((m) => [m.key, templateMonth(cal, m.key, lang)])),
    closing: templateClosing(lang),
    shareLine: templateShareLine(lang),
  }
}
