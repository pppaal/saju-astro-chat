// ink 카드 라우트의 쿼리 화이트리스트 · 디자인 스위치 · 표(간지·한자·폰트) 동기화 · 문구 폴백.
// 실제 satori 렌더(픽셀·크기·네트워크 0)는 inkRender.test.tsx 가 본다.
import { createHash } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { STEMS, BRANCHES } from '@/lib/saju/constants'
import type { SocialCardTone } from '@/lib/social/types'
import {
  BRANCH_TABLE,
  ELEMENTS,
  STEM_TABLE,
  TONES,
  artElement,
  artKeyString,
  cardDesign,
  daysParam,
  defaultTone,
  oneAnimalTitle,
  parseArtKey,
  parseDateLabel,
  parseDays,
  parseFeedLayout,
  parseLists,
  parsePillar,
  parseTone,
} from '@/lib/social/cardDesign/ink/params'
import { sealChars, type ArtKey, type Tone } from '@/lib/social/cardDesign/ink/layouts'
import { HANJA_SET } from '@/lib/social/cardDesign/ink/hanjaSet'
import { HANJA } from '@/lib/social/cardDesign/ink/widths'
import { ANIMALS } from '@/lib/social/cardDesign/ink/art/zodiac'
import { TAROT_COUNT, tarotInfo } from '@/lib/social/cardDesign/ink/art/tarot'
import * as fontData from '@/lib/social/cardDesign/ink/fonts/fontData'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import {
  INK_LABEL,
  artFromGlyph,
  inkCardFromQuery,
  logInkFallback,
  shorten,
} from '@/lib/social/cardDesign/ink/request'

const FONT_DIR = join(process.cwd(), 'src/lib/social/cardDesign/ink/fonts')

beforeEach(() => {
  vi.mocked(logger.warn).mockClear()
})

describe('cardDesign — SOCIAL_CARD_DESIGN 킬 스위치 + d 파라미터', () => {
  it('env 없음 ⇒ ink, d=legacy 만 그 URL 레거시', () => {
    expect(cardDesign(null, undefined)).toBe('ink')
    expect(cardDesign('', '')).toBe('ink')
    expect(cardDesign('ink', undefined)).toBe('ink')
    expect(cardDesign('legacy', undefined)).toBe('legacy')
    expect(cardDesign(' LEGACY ', 'ink')).toBe('legacy')
    expect(cardDesign('banana', 'ink')).toBe('ink')
  })

  it('env legacy/off/false/0 ⇒ 모든 URL 레거시(d=ink 도) — 저장된 URL 도 즉시 롤백', () => {
    for (const env of ['legacy', 'LEGACY', ' off ', 'false', '0']) {
      expect(cardDesign('ink', env), env).toBe('legacy')
      expect(cardDesign(null, env), env).toBe('legacy')
    }
    // 모르는 값은 기본(ink) — 오타로 디자인이 바뀌지 않게, 끄는 쪽만 명시적으로.
    expect(cardDesign(null, 'banana')).toBe('ink')
  })
})

describe('parseArtKey — 엄격한 화이트리스트', () => {
  const ALL: Array<ArtKey | 'pillars'> = [
    { kind: 'moon' },
    { kind: 'solstice' },
    'pillars',
    ...ANIMALS.flatMap((animal) =>
      ELEMENTS.map((element) => ({ kind: 'animal' as const, animal, element }))
    ),
    ...ELEMENTS.map((element) => ({ kind: 'element' as const, element })),
    ...Array.from({ length: TAROT_COUNT }, (_, id) => [
      { kind: 'tarot' as const, id, reversed: false },
      { kind: 'tarot' as const, id, reversed: true },
    ]).flat(),
    { kind: 'planet', planet: 'venus' },
    { kind: 'planet', planet: 'saturn', element: 'earth' },
    { kind: 'ring', today: 0 },
    { kind: 'ring', today: 59 },
  ]

  it('문법 안의 모든 키는 문자열 ↔ 키 왕복', () => {
    for (const a of ALL) expect(parseArtKey(artKeyString(a)), artKeyString(a)).toEqual(a)
  })

  it.each([
    'animal:cat:fire',
    'animal:rat',
    'animal:rat:fire:x',
    'animal:rat:gold',
    'ANIMAL:rat:fire',
    'el:wood:x',
    'el:',
    'tarot:78',
    'tarot:100',
    'tarot:17x',
    'tarot:-1',
    'tarot:',
    'ring:60',
    'ring:123',
    'ring:',
    'planet:pluto',
    'planet:sun:gold',
    'moon:full',
    '<script>',
    'a'.repeat(33),
    'animal:rat:fire'.padEnd(40, ':'),
    '',
    ' ',
  ])('%j ⇒ null', (raw) => {
    expect(parseArtKey(raw)).toBeNull()
  })

  it('null/undefined ⇒ null (절대 throw 안 함)', () => {
    expect(parseArtKey(null)).toBeNull()
    expect(parseArtKey(undefined)).toBeNull()
  })

  it('artElement — 타로 수트는 원소, 메이저·달은 물, 하지는 흙', () => {
    expect(artElement({ kind: 'animal', animal: 'rat', element: 'wood' })).toBe('wood')
    expect(artElement({ kind: 'tarot', id: 17, reversed: false })).toBe('water')
    expect(artElement({ kind: 'tarot', id: 22, reversed: false })).toBe('fire') // Ace of Wands
    expect(artElement({ kind: 'tarot', id: 36 + 14 + 14, reversed: true })).toBe('earth') // Pentacles
    expect(artElement({ kind: 'moon' })).toBe('water')
    expect(artElement({ kind: 'solstice' })).toBe('earth')
    expect(artElement({ kind: 'planet', planet: 'mars', element: 'fire' })).toBe('fire')
  })
})

describe('parseTone — 팔레트(day/night + 색지 4) · metal = 크림', () => {
  it('팔레트 안의 값만, 대소문자 무시', () => {
    for (const t of TONES) expect(parseTone(t)).toBe(t)
    expect(parseTone('NIGHT')).toBe('night')
    expect(parseTone(' wood ')).toBe('wood')
  })

  it('metal ⇒ day (금의 색은 흰색 = 크림 종이, 회색 판은 팔레트에 없다)', () => {
    expect(parseTone('metal')).toBe('day')
  })

  it.each(['purple', 'grey', '', 'day;', '#fff', 'nightnight'])('%j ⇒ null', (raw) => {
    expect(parseTone(raw)).toBeNull()
  })

  it('TONES 는 초안 타입 SocialCardTone 과 같은 집합(양방향 대입 + 런타임)', () => {
    const asDraft: readonly SocialCardTone[] = TONES
    const back: readonly Tone[] = [
      'day',
      'night',
      'wood',
      'fire',
      'earth',
      'water',
    ] satisfies SocialCardTone[]
    expect([...asDraft].sort()).toEqual([...back].sort())
  })

  it('defaultTone — 하늘·카드는 밤 종이, 나머지는 크림', () => {
    expect(defaultTone({ kind: 'tarot', id: 0, reversed: false })).toBe('night')
    expect(defaultTone({ kind: 'moon' })).toBe('night')
    expect(defaultTone({ kind: 'planet', planet: 'sun' })).toBe('night')
    expect(defaultTone({ kind: 'animal', animal: 'ox', element: 'earth' })).toBe('day')
    expect(defaultTone('pillars')).toBe('day')
  })
})

describe('간지 표 — saju 엔진 상수와 같다(드리프트 방지)', () => {
  const EL: Record<string, string> = {
    목: 'wood',
    화: 'fire',
    토: 'earth',
    금: 'metal',
    수: 'water',
  }

  it('STEM_TABLE = STEMS (글자·원소·음양)', () => {
    expect(STEM_TABLE.map((s) => s.ch)).toEqual(STEMS.map((s) => s.name))
    STEMS.forEach((s, i) => {
      expect(STEM_TABLE[i].el).toBe(EL[s.element])
      expect(STEM_TABLE[i].yang).toBe(s.yin_yang === '양')
    })
  })

  it('BRANCH_TABLE = BRANCHES (글자·원소), 동물은 子=쥐 … 亥=돼지 순', () => {
    expect(BRANCH_TABLE.map((b) => b.ch)).toEqual(BRANCHES.map((b) => b.name))
    BRANCHES.forEach((b, i) => expect(BRANCH_TABLE[i].el).toBe(EL[b.element]))
    expect(BRANCH_TABLE.map((b) => b.animal)).toEqual(ANIMALS)
  })
})

describe('parsePillar (p)', () => {
  it('천간+지지 두 글자만', () => {
    expect(parsePillar('甲子')).toEqual({
      stem: '甲',
      stemEl: 'wood',
      stemLabel: 'Yang Wood',
      branch: '子',
      branchEl: 'water',
      branchLabel: 'Rat · Water',
    })
    expect(parsePillar('己未')?.branchLabel).toBe('Goat · Earth')
    expect(parsePillar('癸亥')?.stemLabel).toBe('Yin Water')
  })

  it.each(['子甲', '甲', '甲子丑', '木火', 'AB', '', '甲 子', '🐀子'])('%j ⇒ null', (raw) => {
    expect(parsePillar(raw)).toBeNull()
  })
})

describe('parseDays (days) — 정확히 7칸', () => {
  const week = 'Mon21己巳,Tue22庚午,Wed23辛未,Thu24壬申,Fri25癸酉,Sat26甲戌,Sun27乙亥'

  it('7칸 파싱 + daysParam 왕복', () => {
    const d = parseDays(week)!
    expect(d).toHaveLength(7)
    expect(d[0]).toEqual({
      wd: 'Mon',
      date: '21',
      stem: '己',
      stemEl: 'earth',
      branch: '巳',
      branchEl: 'fire',
    })
    expect(daysParam(d)).toBe(week)
    expect(
      parseDays('Mon1甲子,Tue2乙丑,Wed3丙寅,Thu4丁卯,Fri5戊辰,Sat6己巳,Sun7庚午')![6].date
    ).toBe('7')
  })

  it.each([
    ['6칸', week.split(',').slice(0, 6).join(',')],
    ['8칸', `${week},Mon28丙子`],
    ['요일 오타', week.replace('Mon', 'Mo0')],
    ['날짜 32', week.replace('21', '32')],
    ['날짜 0', week.replace('21', '0')],
    ['천간 아님', week.replace('己巳', '巳巳')],
    ['지지 아님', week.replace('己巳', '己己')],
    ['너무 김', `${week},`.repeat(3)],
    ['빈 값', ''],
  ])('%s ⇒ null', (_, raw) => {
    expect(parseDays(raw)).toBeNull()
  })
})

describe('dl · l · li', () => {
  it('parseDateLabel — 짧은 라틴 날짜만', () => {
    expect(parseDateLabel('Wed · Dec 16')).toBe('Wed · Dec 16')
    expect(parseDateLabel('  Dec   16, 2026 ')).toBe('Dec 16, 2026')
    expect(parseDateLabel('Dec 9–15')).toBe('Dec 9–15')
    for (const bad of ['<b>', 'x'.repeat(29), '🔥 Dec 16', '12월 16일', '', 'a/b']) {
      expect(parseDateLabel(bad), bad).toBeNull()
    }
  })

  it('parseFeedLayout — cover|week, 그 외 almanac', () => {
    expect(parseFeedLayout('cover')).toBe('cover')
    expect(parseFeedLayout('WEEK')).toBe('week')
    expect(parseFeedLayout('grid')).toBe('almanac')
    expect(parseFeedLayout(null)).toBe('almanac')
  })

  it('parseLists — 최대 2묶음 × 4항목, 긴 라벨/항목·콜론 없는 묶음은 버린다', () => {
    expect(parseLists('Good for:Short calls|A walk;Go easy on:Big promises')).toEqual([
      { label: 'Good for', items: ['Short calls', 'A walk'] },
      { label: 'Go easy on', items: ['Big promises'] },
    ])
    expect(parseLists('A:1|2|3|4|5|6')[0].items).toEqual(['1', '2', '3', '4'])
    expect(parseLists('A:x;B:y;C:z')).toHaveLength(2)
    expect(parseLists(`A:${'w'.repeat(25)}|ok`)[0].items).toEqual(['ok'])
    expect(parseLists(`${'L'.repeat(17)}:x`)).toEqual([])
    expect(parseLists('no colon here')).toEqual([])
    expect(parseLists(':x')).toEqual([])
    expect(parseLists(null)).toEqual([])
  })
})

describe('도장(seal) — 번들 한자만, 최대 2자', () => {
  it('번들 밖 글자는 버리고 앞의 2자', () => {
    expect(sealChars('丙午')).toBe('丙午')
    expect(sealChars('A丙🔥午子')).toBe('丙午')
    expect(sealChars('한글丙')).toBe('丙')
    expect(sealChars('龍')).toBe('')
    expect(sealChars('')).toBe('')
  })

  it('HANJA_SET = 폰트 표(widths.HANJA)의 글자 — 도장에 오는 글자는 반드시 그려진다', () => {
    expect([...HANJA_SET].sort()).toEqual(Object.keys(HANJA).sort())
    for (const s of STEM_TABLE) expect(HANJA_SET.has(s.ch)).toBe(true)
    for (const b of BRANCH_TABLE) expect(HANJA_SET.has(b.ch)).toBe(true)
  })
})

describe('번들 폰트 — OFL · base64 = 커밋된 TTF', () => {
  const FILES = Object.keys(fontData.FONT_SHA256)
  const B64: Record<string, string> = {
    'InkSerif-500.ttf': fontData.INK_SERIF_500,
    'InkSerif-Italic.ttf': fontData.INK_SERIF_ITALIC,
    'InkSans-400.ttf': fontData.INK_SANS_400,
    'InkSans-600.ttf': fontData.INK_SANS_600,
    'InkHanja-900.ttf': fontData.INK_HANJA_900,
  }
  const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

  it('fontData 의 base64 가 TTF 파일과 같은 바이트(스크립트 재생성 누락 방지)', () => {
    expect(FILES.sort()).toEqual(Object.keys(B64).sort())
    for (const f of FILES) {
      const disk = readFileSync(join(FONT_DIR, f))
      expect(sha(disk), f).toBe(fontData.FONT_SHA256[f])
      expect(sha(Buffer.from(B64[f], 'base64')), f).toBe(fontData.FONT_SHA256[f])
    }
  })

  it('세 패밀리 모두 SIL OFL 라이선스 파일이 같이 있다', () => {
    for (const f of ['OFL-newsreader.txt', 'OFL-instrumentsans.txt', 'OFL-notoserifkr.txt']) {
      const p = join(FONT_DIR, f)
      expect(existsSync(p), f).toBe(true)
      expect(readFileSync(p, 'utf8')).toContain('SIL OPEN FONT LICENSE')
    }
  })

  it('inkFonts() — TTF(WOFF2 아님), 모듈 캐시(같은 배열)', () => {
    const a = inkFonts()
    expect(a).toBe(inkFonts())
    expect(a.map((f) => `${f.name}/${f.weight}/${f.style}`)).toEqual([
      'InkSerif/500/normal',
      'InkSerif/500/italic',
      'InkSans/400/normal',
      'InkSans/600/normal',
      'InkHanja/900/normal',
    ])
    for (const f of a) {
      const head = new Uint8Array(f.data.slice(0, 4))
      expect(Array.from(head)).toEqual([0, 1, 0, 0]) // TrueType sfnt
    }
  })
})

describe('문구 도우미', () => {
  it('shorten — 단어 경계에서 약 3/4 + …, 짧으면 그대로', () => {
    expect(shorten('Short one')).toBe('Short one')
    const s = shorten('Fire Horse days reward people who finish what they start before noon')
    expect(s.endsWith('…')).toBe(true)
    expect(s.length).toBeLessThan(70)
    expect(s).toBe('Fire Horse days reward people who finish what they…')
    // 공백 없는 긴 토큰도 멈춘다(무한 루프·빈 문자열 없음)
    expect(shorten('x'.repeat(100))).toBe(`${'x'.repeat(75)}…`)
  })

  it('oneAnimalTitle — 띠 제목의 두 번째 동물(caution)을 뺀다, 다른 카테고리는 그대로', () => {
    expect(oneAnimalTitle('Ox rising · Tiger caution (Wood day)', 'zodiac')).toBe(
      'Ox rising (Wood day)'
    )
    expect(oneAnimalTitle('Ox rising · Tiger caution', 'zodiac')).toBe('Ox rising')
    expect(oneAnimalTitle('A · Tiger caution', 'saju')).toBe('A · Tiger caution')
  })

  it('artFromGlyph — 예전 URL(g 만): 일주 = 그 동물+천간 원소, 지지 하나는 동물로 안 그린다', () => {
    expect(artFromGlyph('甲子', 'saju')).toEqual({ kind: 'animal', animal: 'rat', element: 'wood' })
    expect(artFromGlyph('丙午', 'calendar')).toEqual({
      kind: 'animal',
      animal: 'horse',
      element: 'fire',
    })
    expect(artFromGlyph('火', 'saju')).toEqual({ kind: 'element', element: 'fire' })
    // 띠 게시물의 g 는 그날의 지지 — 게시물의 띠와 다른 동물을 같이 그리면 "두 동물" 이 된다.
    expect(artFromGlyph('午', 'zodiac')).toEqual({ kind: 'element', element: 'fire' })
    expect(artFromGlyph('', 'tarot')).toEqual({ kind: 'moon' })
    expect(artFromGlyph('', 'astrology')).toEqual({ kind: 'planet', planet: 'sun' })
    expect(artFromGlyph('', 'compatibility')).toEqual({ kind: 'element', element: 'water' })
    expect(artFromGlyph('🔥', 'saju')).toEqual({ kind: 'element', element: 'earth' })
  })
})

/* ===================== inkCardFromQuery ===================== */

const q = (s: string) => new URLSearchParams(s)
type AnySpec = Record<string, unknown>
const specOf = (c: ReturnType<typeof inkCardFromQuery>) =>
  (c.element.props as { spec: AnySpec }).spec

describe('inkCardFromQuery — 변형별 크기·형식', () => {
  it.each([
    ['', 'feed', 1080, 1350, 'png'],
    ['fmt=jpg', 'feed', 1080, 1350, 'jpeg'],
    ['s=slide&k=cover&i=1&n=5&fmt=jpg', 'slide', 1080, 1350, 'jpeg'],
    ['s=story', 'story', 1080, 1920, 'jpeg'],
    ['s=cover', 'cover', 1080, 1920, 'jpeg'],
    ['s=beat&i=1&n=4', 'beat', 1080, 1920, 'png'],
  ])('%j ⇒ %s %dx%d %s', (qs, variant, w, hh, fmt) => {
    const c = inkCardFromQuery(q(`v=saju&t=Wood%20Rat%20day&h=Start%20small&${qs}`))
    expect(c.variant).toBe(variant)
    expect(c.width).toBe(w)
    expect(c.height).toBe(hh)
    expect(c.format).toBe(fmt)
    expect(c.plan.over).toBe(false)
  })

  it('tone 이 JPEG 배경(종이 색)을 정한다', () => {
    expect(inkCardFromQuery(q('tone=night')).background).toBe('#1b2030')
    expect(inkCardFromQuery(q('tone=day')).background).toBe('#f3ede1')
    expect(inkCardFromQuery(q('tone=wood')).background).toBe('#2f5d3e')
    expect(inkCardFromQuery(q('tone=metal')).background).toBe('#f3ede1')
    // 모르는 tone ⇒ 그림의 기본 종이(타로 = 밤)
    expect(inkCardFromQuery(q('v=tarot&a=tarot%3A17&tone=purple')).background).toBe('#1b2030')
  })

  it('타로 — 키커는 그린 카드 이름(역방향 표시), 도장 없음', () => {
    const c = inkCardFromQuery(q('v=tarot&t=whatever&h=Quiet%20hope&a=tarot%3A17r&g=%E6%B0%B4'))
    const spec = specOf(c)
    expect(spec.kicker).toBe(`${tarotInfo(17).name}, reversed`)
    expect(spec.art).toEqual({ kind: 'tarot', id: 17, reversed: true })
    expect(spec.seal).toBeUndefined()
  })

  it('띠 게시물 — 제목의 두 번째 동물 제거, 도장(그날 지지) 없음', () => {
    const spec = specOf(
      inkCardFromQuery(
        q(
          `v=zodiac&t=${encodeURIComponent('Ox rising · Tiger caution (Wood day)')}&h=Slow%20is%20fine&g=%E5%AF%85&a=animal%3Aox%3Awood`
        )
      )
    )
    expect(spec.kicker).toBe('Ox rising (Wood day)')
    expect(JSON.stringify(spec)).not.toMatch(/tiger/i)
    expect(spec.seal).toBeUndefined()
  })

  it('사주 일진 — p 가 있으면 기둥 블록, 없으면 g 의 한자로 도장(최대 2자)', () => {
    const withPillar = specOf(
      inkCardFromQuery(q('v=saju&h=x&p=%E7%94%B2%E5%AD%90&g=%E7%94%B2%E5%AD%90'))
    )
    expect((withPillar.pillar as { stem: string }).stem).toBe('甲')
    expect(withPillar.seal).toBeUndefined()
    const sealOnly = specOf(inkCardFromQuery(q(`v=saju&h=x&g=${encodeURIComponent('丙午子')}`)))
    expect(sealOnly.seal).toBe('丙午')
    expect(sealOnly.pillar).toBeUndefined()
  })

  it('days 7칸이면 주간 레이아웃, l=almanac 이면 그대로 일진', () => {
    const days = encodeURIComponent(
      'Mon21己巳,Tue22庚午,Wed23辛未,Thu24壬申,Fri25癸酉,Sat26甲戌,Sun27乙亥'
    )
    expect(specOf(inkCardFromQuery(q(`v=zodiac&h=x&days=${days}`))).layout).toBe('week')
    expect(specOf(inkCardFromQuery(q(`v=zodiac&h=x&days=${days}&l=almanac`))).layout).toBe(
      'almanac'
    )
    expect(specOf(inkCardFromQuery(q('v=zodiac&h=x&l=week'))).layout).toBe('almanac') // days 없음
  })

  it('CTA 슬라이드 문구는 코드 고정(모델 문구 무시), 카테고리별', () => {
    const chart = specOf(inkCardFromQuery(q('s=slide&k=cta&i=5&n=5&v=saju&t=Buy%20now!!&b=hurry')))
    expect(chart.headline).toBe('Your chart has eight characters.')
    expect(chart.cta).toBe('Free reading — link in bio')
    expect(chart.art).toBeUndefined()
    expect(specOf(inkCardFromQuery(q('s=slide&k=cta&i=5&n=5&v=tarot&a=tarot%3A3'))).headline).toBe(
      'That card was for everyone.'
    )
    expect(specOf(inkCardFromQuery(q('s=slide&k=cta&i=5&n=5&v=astrology'))).headline).toBe(
      'You are more than a Sun sign.'
    )
  })

  it('슬라이드 i/n 은 1..10 으로 묶인다', () => {
    const s = specOf(inkCardFromQuery(q('s=slide&k=detail&i=99&n=0&t=x')))
    expect(s.n).toBe(1)
    expect(s.i).toBe(1)
    const t = specOf(inkCardFromQuery(q('s=slide&k=detail&i=4&n=40&t=x')))
    expect(t.n).toBe(10)
    expect(t.i).toBe(4)
  })

  it('스토리 — newpost 는 피드 안내 CTA, 그날 스토리는 프로필 링크가 여는 것만, 목록 li 반영', () => {
    const np = specOf(inkCardFromQuery(q('s=story&k=newpost&h=x')))
    expect(np.cta).toBe('See it on our profile')
    expect((np.masthead as { left: string }).left).toBe('New on the feed')
    // the profile link never opens a card: the calendar, or our 2027 pages in their weeks
    const tarot = specOf(inkCardFromQuery(q('s=story&v=tarot&a=tarot%3A0&h=x')))
    expect(tarot.cta).toBe('Your day — link in bio')
    const goat = specOf(inkCardFromQuery(q('s=story&k=y2027&v=tarot&a=tarot%3A0&h=x')))
    expect(goat.cta).toBe('Your 2027 — link in bio')
    expect((goat.masthead as { left: string }).left).toBe('Card of the day')
    const li = specOf(
      inkCardFromQuery(q(`s=story&h=x&li=${encodeURIComponent('Good for:Calls|Walks')}`))
    )
    expect(li.lists).toEqual([{ label: 'Good for', items: ['Calls', 'Walks'] }])
  })

  it('비트 n=0 ⇒ 폴리오 없음(0/0 표시 금지)', () => {
    const s = specOf(inkCardFromQuery(q('s=beat&t=One%20line')))
    expect(s.n).toBe(0)
    expect(s.text).toBe('One line')
  })
})

describe('inkCardFromQuery — 안 맞으면 짧은 필드로 폴백 + 로그', () => {
  const longHook =
    'This is a deliberately long hook that keeps going well past any sensible headline length so that ' +
    'the fitter cannot place it at the minimum size on the page without running out of lines entirely ' +
    'and therefore has to fall back'

  it('긴 후크 ⇒ 짧은 제목으로 바꿔 맞춘다(over 없음) — logInkFallback 이 경고 1회', () => {
    const query = q(`v=saju&t=Wood%20Rat%20day&h=${encodeURIComponent(longHook)}`)
    const c = inkCardFromQuery(query)
    expect(c.plan.over).toBe(false)
    expect(c.fallback).not.toBe('')
    expect(specOf(c).headline).not.toBe(longHook)
    logInkFallback(c, query)
    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(vi.mocked(logger.warn).mock.calls[0][1]).toMatchObject({ variant: 'feed', v: 'saju' })
  })

  it('제목도 없으면 단어 경계 자르기(…)로 맞춘다', () => {
    const c = inkCardFromQuery(q(`s=story&h=${encodeURIComponent(longHook)}`))
    expect(c.plan.over).toBe(false)
    expect(c.fallback).toContain('cut')
    expect(String(specOf(c).headline).endsWith('…')).toBe(true)
  })

  it('맞으면 로그 없음', () => {
    const query = q('v=saju&t=Wood%20Rat%20day&h=Start%20small')
    const c = inkCardFromQuery(query)
    expect(c.fallback).toBe('')
    logInkFallback(c, query)
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('어떤 쿼리도 throw 안 함 — 이상한 값·긴 값·제어문자', () => {
    const long = 'word '.repeat(500)
    const odd = [
      '',
      'v=nope&s=nope&k=nope&tone=nope&a=nope&p=nope&days=nope&l=nope&li=nope&dl=nope',
      `h=${encodeURIComponent(long)}&t=${encodeURIComponent(long)}&b=${encodeURIComponent(long)}`,
      `h=${encodeURIComponent('\u0000\u0007tab\tnew\nline')}`,
      `h=${encodeURIComponent('🔥🐉 한글 中文 ÿ Ω ﬁ')}`,
      `s=slide&k=detail&t=${encodeURIComponent(long)}&b=${encodeURIComponent(long)}`,
      `s=story&li=${encodeURIComponent(`A:${long}|${long};B:${long}`)}`,
      `s=cover&h=${encodeURIComponent('x'.repeat(1000))}`,
      `s=beat&t=${encodeURIComponent('y'.repeat(1000))}&i=-1&n=-1`,
      `g=${encodeURIComponent('甲'.repeat(50))}`,
    ]
    for (const s of odd) {
      for (const v of ['', 'saju', 'tarot', 'zodiac', 'astrology', 'compatibility', 'calendar']) {
        expect(() => inkCardFromQuery(q(`${s}&v=${v}`)), `${v} ${s.slice(0, 40)}`).not.toThrow()
      }
    }
  })

  it('카테고리 라벨은 모두 영어(ink 폰트엔 한글이 없다)', () => {
    for (const l of Object.values(INK_LABEL)) {
      for (const s of Object.values(l)) expect(s).toMatch(/^[\x20-\x7e]+$/)
    }
  })
})
