/**
 * 오프라인 폴백 문서(FX-10).
 *
 * 라이브 점검: 오프라인 화면이 한국어로만 나왔고('오프라인 상태입니다', '다시 시도'…), JS 청크가
 * 캐시에 없어 하이드레이션이 안 돼 '다시 시도'와 재연결 자동 새로고침이 둘 다 죽어 있었다.
 *  - 영어 전용(KO_ENABLED=false)이면 어떤 요청 로케일이 와도 영어 · 한글 0자.
 *  - 문서가 자체 완결(외부 CSS/JS 없음)이고 인라인 스크립트만으로 동작한다.
 *  - 다시 시도: 연결 확인 성공 → 새로고침, 실패 → "아직 오프라인" 안내(새로고침 안 함).
 *  - 'online' 이벤트 → 자동 새로고침. /offline 을 직접 연 경우는 홈으로.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  OFFLINE_COPY,
  offlineCopy,
  offlineLocaleFromHeaders,
  renderOfflineHtml,
} from '@/lib/pwa/offlinePage'

const HANGUL = /[\uac00-\ud7a3]/

describe('renderOfflineHtml — 영어 전용', () => {
  it('요청이 ko 여도 영어 문서, 한글 0자, 제목은 Offline', () => {
    const locale = offlineLocaleFromHeaders(new Headers({ 'x-locale': 'ko' }))
    expect(locale).toBe('en')
    const html = renderOfflineHtml({ locale })
    expect(html).not.toMatch(HANGUL)
    expect(html).toContain('<title>Offline · DestinyPal</title>')
    expect(html).toContain('<html lang="en">')
    expect(html).toContain('You’re offline')
    expect(html).toContain('id="offline-retry"')
    expect(html).toContain('>Try again</button>')
  })

  it('외부 스타일시트·스크립트를 하나도 참조하지 않는다(캐시 한 장으로 완결)', () => {
    const html = renderOfflineHtml({ locale: 'en' })
    expect(html).not.toMatch(/<link[^>]+stylesheet/i)
    expect(html).not.toMatch(/<script[^>]+src=/i)
    expect(html).not.toContain('/_next/')
    // 그림도 문서 안에 — 오프라인에선 이미지 파일을 받을 수 없다.
    expect(html).toContain('<svg aria-hidden="true"')
    expect(html).not.toMatch(/<img|url\(|@import/i)
  })

  it('nonce 가 있으면 인라인 스크립트에 싣고(이스케이프), 없으면 생략한다', () => {
    expect(renderOfflineHtml({ locale: 'en', nonce: 'abc-123' })).toContain(
      '<script nonce="abc-123">'
    )
    expect(renderOfflineHtml({ locale: 'en', nonce: '"><x' })).toContain(
      '<script nonce="&quot;&gt;&lt;x">'
    )
    expect(renderOfflineHtml({ locale: 'en' })).toContain('<script>window.__OFFLINE_COPY__')
  })

  it('ko/en 문구 쌍이 같은 키를 갖고, 영어 쪽엔 한글이 없다', () => {
    expect(Object.keys(OFFLINE_COPY.ko).sort()).toEqual(Object.keys(OFFLINE_COPY.en).sort())
    for (const v of Object.values(OFFLINE_COPY.en)) expect(v).not.toMatch(HANGUL)
    for (const v of Object.values(OFFLINE_COPY.ko)) expect(v.trim().length).toBeGreaterThan(0)
    // 스위치가 꺼져 있으면 ko 를 달라고 해도 영어
    expect(offlineCopy('ko')).toBe(OFFLINE_COPY.en)
  })
})

describe('offlineLocaleFromHeaders — 스위치를 켜면 한국어가 돌아온다', () => {
  it('KO_ENABLED=true: x-locale / 쿠키 / Accept-Language 순', async () => {
    vi.resetModules()
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
    const mod = await import('@/lib/pwa/offlinePage')
    expect(mod.offlineLocaleFromHeaders(new Headers({ 'x-locale': 'ko' }))).toBe('ko')
    expect(mod.offlineLocaleFromHeaders(new Headers({ cookie: 'a=1; locale=ko' }))).toBe('ko')
    expect(mod.offlineLocaleFromHeaders(new Headers({ 'accept-language': 'ko-KR,ko' }))).toBe('ko')
    expect(mod.offlineLocaleFromHeaders(new Headers({ 'accept-language': 'en-US' }))).toBe('en')
    const html = mod.renderOfflineHtml({ locale: 'ko' })
    expect(html).toContain('<html lang="ko">')
    expect(html).toContain('오프라인 상태예요')
    vi.doUnmock('@/i18n/localeSwitch')
    vi.resetModules()
  })
})

// ── 인라인 스크립트 동작(하이드레이션 없이) ─────────────────────────────────────
function mountOfflineDocument(pathname = '/faq') {
  const html = renderOfflineHtml({ locale: 'en' })
  const body = html.match(/<body>([\s\S]*)<\/body>/)![1]
  const script = body.match(/<script>([\s\S]*)<\/script>/)![1]
  document.body.innerHTML = body.replace(/<script>[\s\S]*<\/script>/, '')
  const reload = vi.fn()
  const replace = vi.fn()
  const fakeLocation = { pathname, reload, replace } as unknown as Location
  // 스크립트는 전역 location 을 쓴다 — 함수 인자로 가려 실제 window.location 은 건드리지 않는다.
  const run = new Function('location', script)
  run(fakeLocation)
  return { reload, replace }
}

describe('오프라인 문서 스크립트', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('다시 시도: 아직 오프라인이면 새로고침하지 않고 안내를 띄운다', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)
    const { reload } = mountOfflineDocument()
    const btn = document.getElementById('offline-retry') as HTMLButtonElement
    btn.focus()
    btn.click()
    expect(document.getElementById('offline-status')!.textContent).toBe(OFFLINE_COPY.en.checking)
    // 확인하는 동안 흐려지기만 한다 — disabled 로 두면 키보드 포커스가 버튼에서 사라진다.
    expect(btn.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(btn)
    await vi.advanceTimersByTimeAsync(10)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^\/manifest\.json\?online-check=/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' })
    expect(document.getElementById('offline-status')!.textContent).toBe(
      OFFLINE_COPY.en.stillOffline
    )
    expect(btn.getAttribute('aria-disabled')).toBe('false')
    await vi.advanceTimersByTimeAsync(1000)
    expect(reload).not.toHaveBeenCalled()
  })

  it('다시 시도: 연결이 돌아왔으면 원래 페이지를 새로고침한다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    const { reload, replace } = mountOfflineDocument('/faq')
    ;(document.getElementById('offline-retry') as HTMLButtonElement).click()
    await vi.advanceTimersByTimeAsync(10)
    expect(document.getElementById('offline-status')!.textContent).toBe(OFFLINE_COPY.en.backOnline)
    await vi.advanceTimersByTimeAsync(500)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it("'online' 이벤트만으로 자동 새로고침(버튼 안 눌러도)", async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    const { reload } = mountOfflineDocument('/tarot')
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(500)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('/offline 을 직접 연 경우엔 홈으로 보낸다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    const { reload, replace } = mountOfflineDocument('/offline')
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(500)
    expect(replace).toHaveBeenCalledWith('/')
    expect(reload).not.toHaveBeenCalled()
  })

  it("'online' 이 안 와도 주기 확인으로 돌아오면 새로고침한다", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const { reload } = mountOfflineDocument('/faq')
    await vi.advanceTimersByTimeAsync(8000) // 1차 확인 실패
    expect(reload).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(8500) // 2차 확인 성공 → 새로고침
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
