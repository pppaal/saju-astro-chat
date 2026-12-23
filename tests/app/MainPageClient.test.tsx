import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 이 파일은 한국어 서빙 경로를 검증하므로
// 재활성화 회귀 테스트로 남긴다(owner decision 20). 영어 전용 기본 동작은 tests/i18n/enOnly.*.test.ts · tests/proxy.enOnly.test.ts.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
import { act, render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

// --- Mocks -----------------------------------------------------------------

const mockUseSession = vi.fn(() => ({ status: 'unauthenticated' as string }))
vi.mock('next-auth/react', () => ({
  useSession: () => mockUseSession(),
}))

const mockRouterPush = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockRouterPush }),
}))

const mockSetLocale = vi.fn()
const mockI18n = { locale: 'en' as 'en' | 'ko', setLocale: mockSetLocale }
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => mockI18n,
}))

// framer-motion → plain DOM elements so AnimatePresence children render
// synchronously without animation timers.
vi.mock('framer-motion', () => {
  const React = require('react')
  const passthrough = (tag: string) => {
    const Motion = React.forwardRef(({ children, ...props }: any, ref: any) => {
      // Drop motion-only props that React would warn about on DOM nodes.
      const { animate, initial, exit, transition, whileHover, whileTap, layout, ...rest } = props
      return React.createElement(tag, { ...rest, ref }, children)
    })
    Motion.displayName = `motion.${tag}`
    return Motion
  }
  return {
    motion: new Proxy({}, { get: (_t, tag: string) => passthrough(tag) }),
    AnimatePresence: ({ children }: any) => React.createElement(React.Fragment, null, children),
  }
})

vi.mock('@vercel/speed-insights/next', () => ({ SpeedInsights: () => null }))

// CSS module — return identity proxy so className lookups never crash.
vi.mock('@/app/(main)/main-page.module.css', () => ({
  default: new Proxy({}, { get: (_t, k: string) => k }),
}))

// Heavy / browser-only children mocked to lightweight stand-ins that expose
// the props the page wires into them so we can assert behavior.
vi.mock('@/app/(main)/components', () => ({
  ParticleCanvas: () => <div data-testid="particle-canvas" />,
}))

vi.mock('@/components/PrefetchLinks', () => ({ default: () => <div data-testid="prefetch" /> }))

vi.mock('@/components/ui/MenuDrawerPanel', () => ({
  MenuDrawerPanel: ({ open, onClose }: any) => (
    <div data-testid="menu-drawer" data-open={String(open)}>
      <button onClick={onClose}>close-drawer</button>
    </div>
  ),
}))

vi.mock('@/components/pwa/PWAInstallPrompt', () => ({
  default: () => <div data-testid="pwa-prompt" />,
}))

const mockOnRequireBirth = vi.fn()
const mockOnOpenBirth = vi.fn()
vi.mock('@/app/(main)/components/HomeChatInput', () => ({
  default: ({ onRequireBirth, onOpenBirth, birthInfo, lightMode }: any) => (
    <div
      data-testid="home-chat-input"
      data-light={String(lightMode)}
      data-has-birth={String(!!birthInfo)}
    >
      <button onClick={() => onRequireBirth('what is my fortune')}>require-birth</button>
      <button onClick={() => onRequireBirth('love this year?', { saju: false, astro: true })}>
        require-birth-astro
      </button>
      <button onClick={() => onOpenBirth()}>chat-open-birth</button>
    </div>
  ),
}))

let savedHandler: ((info: any) => void) | null = null
let deletedHandler: (() => void) | null = null
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({
  default: ({ open, onClose, onSaved, onDeleted }: any) => {
    savedHandler = onSaved
    deletedHandler = onDeleted
    return (
      <div data-testid="birth-modal" data-open={String(open)}>
        <button onClick={onClose}>modal-close</button>
        <button
          onClick={() =>
            onSaved({
              birthDate: '1995-02-09',
              birthTime: '06:40',
              gender: 'male',
              savedAt: '2026-01-01T00:00:00.000Z',
            })
          }
        >
          modal-save
        </button>
        <button onClick={onDeleted}>modal-delete</button>
      </div>
    )
  },
}))

vi.mock('@/components/branding/HexDPLogo', () => ({ default: () => <div data-testid="logo" /> }))

vi.mock('@/components/ui/AppHeader', () => ({
  AppHeader: ({ onMenuClick, rightSlot, centerSlot }: any) => (
    <header data-testid="app-header">
      <button onClick={onMenuClick}>menu</button>
      <span>{centerSlot}</span>
      {rightSlot}
    </header>
  ),
  AppHeaderIconButton: ({ onClick, children, label }: any) => (
    <button onClick={onClick} aria-label={label}>
      {children}
    </button>
  ),
}))

const mockGetStoredBirthInfo = vi.fn(() => null as any)
const mockBuildCounselorHref = vi.fn(() => '/counselor?x=1')
vi.mock('@/app/(main)/birthInfoStorage', () => ({
  getStoredBirthInfo: () => mockGetStoredBirthInfo(),
  saveBirthInfo: vi.fn(),
  buildCounselorHref: (...args: any[]) => mockBuildCounselorHref(...args),
  // buildBirthHref(서비스 딥링크)가 쓰는 헬퍼 — 쿼리 문자열만 만들면 충분.
  buildReportBirthQuery: (info: any, locale: string) =>
    info ? `date=${info.birthDate}&gender=${info.gender}&lang=${locale}` : `lang=${locale}`,
}))

import MainPageClient, { SCROLLING_HOME_QUERY } from '@/app/(main)/MainPageClient'
import fs from 'fs'
import path from 'path'

const baseMessages = {} as any

function renderPage() {
  return render(<MainPageClient initialLocale="en" initialMessages={baseMessages} />)
}

beforeEach(() => {
  mockUseSession.mockReturnValue({ status: 'unauthenticated' })
  mockI18n.locale = 'en'
  mockGetStoredBirthInfo.mockReturnValue(null)
  mockRouterPush.mockReset()
  mockBuildCounselorHref.mockClear()
  savedHandler = null
  deletedHandler = null
  ;(global.fetch as any) = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ user: {} }),
  })
})

afterEach(() => {
  cleanup()
})

describe('MainPageClient', () => {
  it('renders the hero, header and chat input for a guest with no saved birth info', () => {
    renderPage()
    expect(
      screen.getByRole('heading', { name: /Korean Astrology × Western Zodiac/i })
    ).toBeInTheDocument()
    expect(screen.getByTestId('app-header')).toBeInTheDocument()
    expect(screen.getByTestId('home-chat-input')).toBeInTheDocument()
    // Guest, no birth → cosmic (not light) surface and CTA prompt visible.
    expect(screen.getByText(/Start by entering your birth details/i)).toBeInTheDocument()
    expect(screen.getByTestId('home-chat-input')).toHaveAttribute('data-light', 'false')
  })

  // 데스크톱 한 화면 홈: 배너가 떠 있는 동안 줄인 히어로를 답한 뒤에도 그 화면에선 그대로 둔다
  // (.homeBodyBannerSeen) — 답하는 순간 히어로가 다시 펴지며 'Explore readings' 가 밀리지 않게.
  it('keeps the banner-time hero after the bottom card closes, until the page is left', async () => {
    const html = document.documentElement
    const { container, unmount } = renderPage()
    const body = () => container.querySelector('.homeBody')
    expect(body()).not.toBeNull()
    expect(body()!.className).not.toContain('homeBodyBannerSeen')
    act(() => html.setAttribute('data-bottom-overlay', 'open'))
    await waitFor(() => expect(body()!.className).toContain('homeBodyBannerSeen'))
    act(() => html.removeAttribute('data-bottom-overlay'))
    await new Promise((r) => setTimeout(r, 0))
    expect(body()!.className).toContain('homeBodyBannerSeen')
    unmount()
    // 다음에 연 홈(배너 없음)은 원래 히어로.
    const next = renderPage()
    await new Promise((r) => setTimeout(r, 0))
    expect(next.container.querySelector('.homeBody')!.className).not.toContain('homeBodyBannerSeen')
  })

  it('renders Korean copy when locale is ko', () => {
    mockI18n.locale = 'ko'
    renderPage()
    expect(screen.getByRole('heading', { name: /AI가 풀어내는 당신의 운명/ })).toBeInTheDocument()
    expect(screen.getByText(/먼저 생년월일을 입력하세요/)).toBeInTheDocument()
  })

  it('toggles locale via the header EN/KO button', () => {
    // locale=en → next label KO, aria '한국어로 전환'.
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '한국어로 전환' }))
    expect(mockSetLocale).toHaveBeenCalledWith('ko')
  })

  it('toggles locale to en when current locale is ko', () => {
    mockI18n.locale = 'ko'
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Switch to English' }))
    expect(mockSetLocale).toHaveBeenCalledWith('en')
  })

  it('opens the menu drawer and closes it', () => {
    renderPage()
    const drawer = screen.getByTestId('menu-drawer')
    expect(drawer).toHaveAttribute('data-open', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'menu' }))
    expect(screen.getByTestId('menu-drawer')).toHaveAttribute('data-open', 'true')
    fireEvent.click(screen.getByText('close-drawer'))
    expect(screen.getByTestId('menu-drawer')).toHaveAttribute('data-open', 'false')
  })

  it('opens birth modal from the CTA button', () => {
    renderPage()
    expect(screen.getByTestId('birth-modal')).toHaveAttribute('data-open', 'false')
    fireEvent.click(screen.getByText(/Start by entering your birth details/i))
    expect(screen.getByTestId('birth-modal')).toHaveAttribute('data-open', 'true')
  })

  it('renders all MORE_SERVICES entries (list open by default) and collapses on toggle', () => {
    renderPage()
    // 리포트 목록은 메인에서 기본 펼침(servicesOpen=true).
    const toggle = screen.getByRole('button', { name: /Explore readings/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Tarot Counselor')).toBeInTheDocument()
    expect(screen.getByText('Compatibility Report')).toBeInTheDocument()
    expect(screen.getByText('Fortune Calendar')).toBeInTheDocument()
    expect(screen.getByText('Saju · Astrology Report')).toBeInTheDocument()
    // Report link with no saved birth → bare /integrated-report deep link.
    const reportLink = screen.getByText('Saju · Astrology Report').closest('a')
    expect(reportLink?.getAttribute('href')).toContain('/integrated-report')
    expect(reportLink?.getAttribute('href')).toContain('lang=en')
    // 토글을 누르면 접힌다. (리렌더 후 노드를 새로 조회)
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: /Explore readings/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })

  // 무료(로그인·크레딧 불필요) 리포트에만 FREE 배지 — 크레딧을 쓰는 상담사(타로·궁합)와
  // 무료 리포트가 라벨 없이 섞이지 않게.
  it('labels only the free reports with a FREE badge, not the paid counselors', () => {
    renderPage()
    const badgeOf = (title: string) =>
      screen.getByText(title).closest('a')!.querySelector('.homeServiceFreeBadge')
    for (const free of [
      'Compatibility Report',
      'Saju · Astrology Report',
      'Fortune Calendar',
      'Life Flow',
    ]) {
      expect(badgeOf(free)?.textContent).toBe('FREE')
    }
    for (const paid of ['Tarot Counselor', 'Compatibility Counselor']) {
      expect(badgeOf(paid)).toBeNull()
    }
  })

  // 성장 계획 #2 — /2027 무료 미리보기 진입점. 서버가 판매 플래그를 넘길 때만 보인다.
  it('shows the free /2027 preview entry only when the year sales flag is open', () => {
    const { unmount } = render(
      <MainPageClient initialLocale="en" initialMessages={baseMessages} yearOpen />
    )
    const link = screen.getByText('Your 2027').closest('a')!
    expect(link.getAttribute('href')).toBe('/2027')
    expect(link.querySelector('.homeServiceFreeBadge')?.textContent).toBe('FREE')
    expect(screen.getByText('Free 2027 preview')).toBeInTheDocument()
    unmount()
    renderPage()
    expect(screen.queryByText('Your 2027')).toBeNull()
  })

  it('page.tsx passes the year sales flag to the client', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/app/(main)/page.tsx'), 'utf8')
    expect(src).toMatch(/yearOpen=\{isYearReportEnabled\(\)\}/)
  })

  // 목록 밖(이 컴포넌트 뒤)에 두면 데스크톱 한 화면에선 뒤에 가려 안 보였다.
  it('draws the founder line as the last row of the list, and no empty row without one', () => {
    const { container, unmount } = render(
      <MainPageClient
        initialLocale="en"
        initialMessages={baseMessages}
        founderLine={<p>Founded by Test Person.</p>}
      />
    )
    const last = container.querySelector('.homeServiceDropList')!.lastElementChild!
    expect(last.className).toBe('homeFounderLine')
    expect(last).toHaveTextContent('Founded by Test Person.')
    unmount()
    const empty = renderPage().container
    expect(empty.querySelector('.homeServiceDropList')).not.toBeNull()
    expect(empty.querySelector('.homeFounderLine')).toBeNull()
  })

  it('clicking a service link collapses the list', () => {
    renderPage()
    // 기본 펼침 상태 → 서비스 링크를 누르면 목록이 접힌다.
    const tarotLink = screen.getByText('Tarot Counselor').closest('a')!
    fireEvent.click(tarotLink)
    expect(screen.getByRole('button', { name: /Explore readings/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })

  it('shows the premium-white surface and birth chip when birth info is stored', async () => {
    mockGetStoredBirthInfo.mockReturnValue({
      birthDate: '1995-02-09',
      birthTime: '06:40',
      gender: 'male',
      savedAt: '2026-01-01T00:00:00.000Z',
    })
    renderPage()
    // useEffect hydrates birthInfo from storage after mount.
    await waitFor(() =>
      expect(screen.getByTestId('home-chat-input')).toHaveAttribute('data-light', 'true')
    )
    // Chip shows the formatted subject (am time, gender).
    expect(screen.getByText(/Client:/)).toBeInTheDocument()
    expect(screen.getByText(/1995-02-09 6:40am \(M\)/)).toBeInTheDocument()
  })

  it('treats an authenticated user as premium-white and syncs the profile', async () => {
    mockUseSession.mockReturnValue({ status: 'authenticated' })
    renderPage()
    await waitFor(() =>
      expect(screen.getByTestId('home-chat-input')).toHaveAttribute('data-light', 'true')
    )
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith('/api/me/profile', expect.any(Object))
    )
  })

  it('routes to the counselor after saving birth info that came from a pending question', async () => {
    renderPage()
    // Fire the chat "require birth" path → remembers the question + opens modal.
    fireEvent.click(screen.getByText('require-birth'))
    expect(screen.getByTestId('birth-modal')).toHaveAttribute('data-open', 'true')
    // Now save in the modal → should push to the counselor href.
    fireEvent.click(screen.getByText('modal-save'))
    await waitFor(() => expect(mockBuildCounselorHref).toHaveBeenCalled())
    expect(mockRouterPush).toHaveBeenCalledWith('/counselor?x=1')
  })

  // 예전엔 생일 모달 경로에서 메인에서 고른 소스를 버려, 점성만 골라도 상담사가 둘 다로 시작했다.
  it('keeps the source choice made on the home page through the birth modal', async () => {
    renderPage()
    fireEvent.click(screen.getByText('require-birth-astro'))
    fireEvent.click(screen.getByText('modal-save'))
    await waitFor(() => expect(mockBuildCounselorHref).toHaveBeenCalled())
    const args = mockBuildCounselorHref.mock.calls[0]
    expect(args[1]).toBe('love this year?')
    expect(args[3]).toEqual({ saju: false, astro: true })
  })

  it('saving birth info opened via edit (no pending question) stays on the page', async () => {
    renderPage()
    fireEvent.click(screen.getByText(/Start by entering your birth details/i))
    fireEvent.click(screen.getByText('modal-save'))
    // No pending question → no router push to counselor.
    await waitFor(() =>
      expect(screen.getByTestId('home-chat-input')).toHaveAttribute('data-has-birth', 'true')
    )
    expect(mockBuildCounselorHref).not.toHaveBeenCalled()
    expect(mockRouterPush).not.toHaveBeenCalled()
  })

  it('clearing birth info removes the chip and resets to the CTA', async () => {
    mockGetStoredBirthInfo.mockReturnValue({
      birthDate: '1995-02-09',
      birthTime: '06:40',
      gender: 'male',
      savedAt: '2026-01-01T00:00:00.000Z',
    })
    renderPage()
    await waitFor(() => expect(screen.getByText(/Client:/)).toBeInTheDocument())
    fireEvent.click(screen.getByText('modal-delete'))
    await waitFor(() =>
      expect(screen.getByText(/Start by entering your birth details/i)).toBeInTheDocument()
    )
  })
})

// 가로로 눕힌 낮은 폰 화면 — main-page.module.css 의 해당 @media 머리.
const LANDSCAPE_SHORT =
  '@media (max-width: 767px) and (orientation: landscape) and (max-height: 500px),\n' +
  '  (pointer: coarse) and (orientation: landscape) and (max-height: 500px) {'

// 홈 스크롤 잠금은 데스크톱에서만. 폰·터치 화면은 문서가 보통 페이지처럼 스크롤돼야 한다
// (예전엔 폰에서도 html/body 를 잠가 서비스 목록이 몇 px 로 눌리고 아무것도 스크롤되지 않았다).
describe('MainPageClient scroll lock', () => {
  type Listener = () => void

  function stubScrollingQuery(initial: boolean) {
    const listeners = new Set<Listener>()
    const mql = {
      matches: initial,
      media: SCROLLING_HOME_QUERY,
      addEventListener: vi.fn((_type: string, l: Listener) => listeners.add(l)),
      removeEventListener: vi.fn((_type: string, l: Listener) => listeners.delete(l)),
    }
    const original = window.matchMedia.bind(window)
    const spy = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((q: string) =>
        q === SCROLLING_HOME_QUERY ? (mql as unknown as MediaQueryList) : original(q)
      )
    return {
      spy,
      listeners,
      change(next: boolean) {
        mql.matches = next
        listeners.forEach((l) => l())
      },
    }
  }

  const overflow = () => ({
    html: document.documentElement.style.overflow,
    body: document.body.style.overflow,
  })

  let stub: ReturnType<typeof stubScrollingQuery> | null = null
  afterEach(() => {
    stub?.spy.mockRestore()
    stub = null
    document.documentElement.style.overflow = ''
    document.body.style.overflow = ''
  })

  it('covers phones and touch screens, not only very short viewports', () => {
    expect(SCROLLING_HOME_QUERY).toContain('(max-width: 767px)')
    expect(SCROLLING_HOME_QUERY).toContain('(pointer: coarse)')
    expect(SCROLLING_HOME_QUERY).toContain('(max-height: 620px)')
  })

  it('locks html/body on desktop and restores them on unmount', () => {
    stub = stubScrollingQuery(false)
    document.body.style.overflow = 'auto'
    const { unmount } = renderPage()
    expect(stub.spy).toHaveBeenCalledWith(SCROLLING_HOME_QUERY)
    expect(overflow()).toEqual({ html: 'hidden', body: 'hidden' })
    unmount()
    expect(overflow()).toEqual({ html: '', body: 'auto' })
    expect(stub.listeners.size).toBe(0)
  })

  it('leaves the document scrollable on phones / touch screens', () => {
    stub = stubScrollingQuery(true)
    renderPage()
    expect(overflow()).toEqual({ html: '', body: '' })
  })

  it('follows the media query when it changes (rotate, resize, dock a keyboard)', () => {
    stub = stubScrollingQuery(false)
    renderPage()
    expect(overflow().body).toBe('hidden')
    stub.change(true)
    expect(overflow()).toEqual({ html: '', body: '' })
    stub.change(false)
    expect(overflow()).toEqual({ html: 'hidden', body: 'hidden' })
  })

  // JS 쿼리와 CSS 의 폰 스크롤 블록이 어긋나면, 레이아웃은 풀렸는데 문서는 잠기는(또는 반대) 상태가 된다.
  it('keeps the CSS phone-scroll block in step with the JS query', () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), 'src/app/(main)/main-page.module.css'),
      'utf8'
    )
    const block = css.split('@media (max-width: 767px), (pointer: coarse) {')[1] ?? ''
    expect(block).not.toBe('')
    const container = block.slice(block.indexOf('.homeContainer {'))
    expect(container).toMatch(/position:\s*relative/)
    expect(container).toMatch(/overflow:\s*visible/)
    expect(block).toMatch(/\.homeChatBar\s*{[^}]*position:\s*sticky/)
    expect(block).toMatch(/\.homeServiceDropList\s*{[^}]*overflow:\s*visible/)
  })

  // 첫 방문(쿠키 배너) · 재방문(앱 설치 안내) 폰 화면에서도 입력창이 첫 화면에 있어야 한다.
  // 예전엔 하단 안내가 떠 있는 동안 입력창을 흐름대로 내려(position: relative) 페이지
  // 맨 끝에 뒀고, 쿠키 배너가 뜨는 모든 첫 방문 폰 화면에 메인 CTA 가 없었다(e2e
  // mobile-visibility 실패: textarea 바닥 950 > 667). 이제 늘 sticky 로 안내 바로 위에 선다.
  it('keeps the composer sticky above bottom cards instead of dropping it into the flow', () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), 'src/app/(main)/main-page.module.css'),
      'utf8'
    )
    const block = css.split('@media (max-width: 767px), (pointer: coarse) {')[1] ?? ''
    const bar = block.match(/\n {2}\.homeChatBar\s*{([^}]*)}/)?.[1] ?? ''
    expect(bar).toMatch(/position:\s*sticky/)
    // 키보드와 하단 안내 중 더 높은 쪽 바로 위.
    expect(bar).toMatch(/bottom:\s*max\(var\(--kb-inset, 0px\), var\(--bottom-overlay-h, 0px\)\)/)
    // 화면 맨 아래에 붙을 땐 홈 인디케이터 여백.
    expect(bar).toContain('env(safe-area-inset-bottom')
    // 안내가 떠 있을 때 입력창을 흐름대로 내리는 예전 규칙이 세로 폰에 돌아오면 안 된다
    // (가로로 눕힌 낮은 화면 전용 블록에만 있다 — 아래 테스트).
    // .homeChatBar 자체만 본다 — 데스크톱 한 화면의 .homeChatBarInner 안쪽 여백 규칙은
    // 입력창을 흐름대로 내리지 않으므로 걸리면 안 된다.
    const [portrait, landscape = ''] = css.split(LANDSCAPE_SHORT)
    expect(portrait).not.toMatch(/data-bottom-overlay\]\)\s*\.homeChatBar(?![\w-])/)
    expect(landscape.slice(landscape.indexOf('\n}\n'))).not.toMatch(
      /data-bottom-overlay\]\)\s*\.homeChatBar(?![\w-])/
    )
    // 페이지 끝은 안내 높이만큼 띄워 맨 아래에서 마지막 카드 → 입력창 → 안내가 겹치지 않게.
    expect(block).toMatch(/\.homeBody\s*{[^}]*padding-bottom:\s*var\(--bottom-overlay-h, 0px\)/)
  })

  // 가로로 눕힌 폰(높이 ≤ 500px)에선 입력창(약 200px)과 하단 안내를 둘 다 하단에 고정하면
  // 화면이 거의 다 덮이고, 겹치거나 맨 아래 서비스 카드가 보이지 않았다. 안내가 떠 있는
  // 동안만 입력창을 흐름대로 두고(맨 아래로 내리면 안내 위), 안내가 없으면 하단 고정.
  it('drops the composer into the flow above a bottom card only on short landscape phones', () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), 'src/app/(main)/main-page.module.css'),
      'utf8'
    )
    const after = css.split(LANDSCAPE_SHORT)[1] ?? ''
    expect(after).not.toBe('')
    const block = after.slice(0, after.indexOf('\n}\n'))
    expect(block).toMatch(
      /:global\(html\[data-bottom-overlay\]\) \.homeChatBar\s*{[^}]*position:\s*relative;[^}]*bottom:\s*auto;/
    )
    // 글을 쓰는 동안 안내가 비켜 서도 페이지 끝 여백은 그대로(스크롤이 밀려 입력창이 안내
    // 밑에 깔리지 않게).
    expect(block).toMatch(
      /\.homeBody\s*{[^}]*padding-bottom:\s*var\(--bottom-overlay-reserve, 0px\)/
    )
  })
})
