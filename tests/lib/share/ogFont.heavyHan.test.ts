/**
 * ogFont — 굵은 헤드라인 보조 폰트(loadOgFontsWithHeavyHan). 구글 폰트 fetch 는 모킹한다.
 * Black Han Sans 엔 한자가 없고 콜론이 기울어 있어서, 헤드라인의 한자·콜론만 Noto Sans KR 900 으로.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const fetchMock = () => vi.mocked(global.fetch)

/** css2 요청 → 가짜 CSS(truetype url), 폰트 요청 → 패밀리·굵기·글자를 담은 바이트. */
function fakeGoogleFonts(opts: { fail900?: boolean } = {}) {
  fetchMock().mockImplementation(async (input) => {
    const url = String(input)
    if (url.startsWith('https://fonts.googleapis.com/css2')) {
      const u = new URL(url)
      if (opts.fail900 && (u.searchParams.get('family') || '').endsWith(':wght@900')) {
        return new Response('nope', { status: 500 })
      }
      const key = encodeURIComponent(
        `${u.searchParams.get('family')}|${u.searchParams.get('text')}`
      )
      return new Response(
        `@font-face { src: url(https://fonts.gstatic.test/${key}) format('truetype'); }`
      )
    }
    const key = decodeURIComponent(url.split('/').pop() || '')
    return new Response(new TextEncoder().encode(key))
  })
}

function cssRequests(): Array<{ family: string; text: string }> {
  return fetchMock()
    .mock.calls.map((c) => String(c[0]))
    .filter((u) => u.startsWith('https://fonts.googleapis.com/css2'))
    .map((u) => {
      const p = new URL(u).searchParams
      return { family: p.get('family') || '', text: p.get('text') || '' }
    })
}

const decode = (b: ArrayBuffer) => new TextDecoder().decode(b)

beforeEach(() => {
  vi.resetModules()
  fetchMock().mockReset()
})

describe('loadOgFontsWithHeavyHan', () => {
  it('headline hanja and colons go to Noto Sans KR 900 (HeavyHan); Black Han Sans subset drops the colon', async () => {
    fakeGoogleFonts()
    const { loadOgFontsWithHeavyHan, HEAVY_HAN_FONT } = await import('@/lib/share/ogFont')
    const fonts = await loadOgFontsWithHeavyHan('2027 is 丁未: yin Fire', 'KOREAN ZODIAC', '丁未')
    const reqs = cssRequests()
    const heavy = reqs.find((r) => r.family.startsWith('Black Han Sans'))!
    expect(heavy.text).not.toContain(':')
    expect(heavy.text).toContain('F')
    const han = reqs.find((r) => r.family === 'Noto Sans KR:wght@900')!
    expect(Array.from(han.text).sort()).toEqual([':', '丁', '未'].sort())
    expect(fonts.map((f) => `${f.name}:${f.weight}`)).toEqual([
      'NotoKR:700',
      'NotoKR:400',
      'HeavyKR:800',
      `${HEAVY_HAN_FONT}:800`,
    ])
    expect(decode(fonts[3].data)).toContain('Noto Sans KR:wght@900')
  })

  it('a headline without hanja or colons behaves like loadOgFonts (no extra font)', async () => {
    fakeGoogleFonts()
    const { loadOgFontsWithHeavyHan } = await import('@/lib/share/ogFont')
    const fonts = await loadOgFontsWithHeavyHan('Fire meets water today', 'SAJU')
    expect(fonts.map((f) => f.name)).toEqual(['NotoKR', 'NotoKR', 'HeavyKR'])
    expect(cssRequests().some((r) => r.family.endsWith(':wght@900'))).toBe(false)
  })

  it('if the 900 subset fails, the colon stays in Black Han Sans (no missing glyph)', async () => {
    fakeGoogleFonts({ fail900: true })
    const { loadOgFontsWithHeavyHan } = await import('@/lib/share/ogFont')
    const fonts = await loadOgFontsWithHeavyHan('2027: Feb 4', 'SAJU')
    expect(fonts.map((f) => f.name)).toEqual(['NotoKR', 'NotoKR', 'HeavyKR'])
    expect(decode(fonts[2].data)).toContain(':')
  })

  it('loadOgFonts always asks for the letters of our name, so that it is drawn in one font', async () => {
    fakeGoogleFonts()
    const { loadOgFonts } = await import('@/lib/share/ogFont')
    await loadOgFonts('We')
    const body = cssRequests().find((r) => r.family.startsWith('Noto Sans KR'))!
    for (const letter of 'DestinyPal') expect(body.text).toContain(letter)
  })

  it('loadOgFonts keeps the colon in the Black Han Sans subset (other OG images unchanged)', async () => {
    fakeGoogleFonts()
    const { loadOgFonts } = await import('@/lib/share/ogFont')
    await loadOgFonts('10:46am')
    const heavy = cssRequests().find((r) => r.family.startsWith('Black Han Sans'))!
    expect(heavy.text).toContain(':')
  })
})
