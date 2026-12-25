/**
 * 첫 방문 쿠키 배너(하단 안내 카드)가 각 페이지의 메인 동작을 덮지 않게 하는 CSS 계약.
 *
 * 실제 겹침(elementFromPoint)은 브라우저에서만 잴 수 있어 Playwright
 * (e2e/consent-banner-overlap.spec.ts)로 확인한다. 여기서는 그 결과를 만든 규칙이 사라지거나
 * 엉뚱하게 바뀌지 않게 묶는다 — CSS 는 postcss 로 읽어 공백 · 줄바꿈 · 주석 같은 모양 차이에는
 * 흔들리지 않고, 규칙의 뜻(어디에 걸리고 무엇을 하는지)만 본다:
 *  - 타로 입력창(ChatInputArea)과 두 상담사의 입력칸(counselor/chat/Composer)은 배너 위로 올라선다
 *    (메인 홈은 바깥 래퍼가 이미 올라서므로 제외 — 두 번 뜨면 안 된다).
 *  - 열린 모달 대화창(aria-modal)이 있는 동안 배너는 비켜 서고, 닫히면 돌아온다 — 생년월일 창,
 *    궁합 상담사의 두 사람 정보 창, 메뉴 서랍 등 어떤 대화창이든. 닫힌 채 DOM 에 남는 대화창
 *    (hidden)은 셈하지 않는다.
 *  - 데스크톱 한 화면 홈도 배너가 떠 있는 동안 입력창이 그 위에 서고, 낮은 화면은 히어로를 더
 *    줄인다. 배너에 답한 뒤에도 그 화면에선 줄인 히어로 그대로라(.homeBodyBannerSeen) 입력창만
 *    배너가 비운 자리로 내려간다.
 *  - 키가 낮은 폰 홈은 히어로를 줄여 두 버튼이 sticky 입력창 밑에 깔리지 않는다.
 *  - /calendar 알림(링크 알림 · 'Link copied.' · .ics)은 배너 위에 선다 — 배너에 아직 답하지 않은
 *    첫 방문에서도 링크 주소와 'Copy link' 를 누를 수 있다.
 */
import fs from 'node:fs'
import path from 'node:path'
import postcss, { type AtRule, type Rule } from 'postcss'
import { describe, it, expect } from 'vitest'

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')

interface FlatRule {
  /** 공백을 모두 뺀 선택자. */
  selector: string
  /** 쉼표로 나뉜 선택자 하나하나(앞뒤 공백 정리, 안쪽 공백은 하나로). */
  selectors: string[]
  /** 감싼 @media 조건(바깥부터, 공백 정리). 맨 바깥 규칙이면 빈 배열. */
  media: string[]
  decls: Record<string, string>
}

const squash = (s: string) => s.replace(/\s+/g, '')

function rulesOf(file: string): FlatRule[] {
  const out: FlatRule[] = []
  postcss.parse(read(file)).walkRules((rule: Rule) => {
    const media: string[] = []
    for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'atrule' && (p as AtRule).name === 'media') {
        media.unshift((p as AtRule).params.replace(/\s+/g, ' ').trim())
      }
    }
    const decls: Record<string, string> = {}
    rule.walkDecls((d) => {
      decls[d.prop] = d.value.replace(/\s+/g, ' ').trim()
    })
    out.push({
      selector: squash(rule.selector),
      selectors: rule.selectors.map((sel) => sel.replace(/\s+/g, ' ').trim()),
      media,
      decls,
    })
  })
  return out
}

const INPUT_CSS = rulesOf('src/components/destiny-map/chat-panels/ChatInputArea.module.css')
const CHAT_CSS = rulesOf('src/components/counselor/chat/chat.module.css')
const CAL_CSS = rulesOf('src/components/calendar/fortune/FortuneCalendar.module.css')
const HOME_CSS = rulesOf('src/app/(main)/main-page.module.css')
const GLOBAL_CSS = rulesOf('src/app/globals.css')

const topLevel = (rules: FlatRule[], selector: string) =>
  rules.filter((r) => r.media.length === 0 && r.selector === squash(selector))

describe('chat composers stand above the cookie banner (tarot · destiny · compatibility)', () => {
  const base = topLevel(INPUT_CSS, '.inputArea')[0]

  it('lifts the shared input box by the published overlay height', () => {
    const lift = INPUT_CSS.find(
      (r) =>
        r.media.length === 0 &&
        r.selector.includes('html[data-bottom-overlay]') &&
        r.selector.includes('.inputArea') &&
        !r.selector.includes('[data-bottom-composer]')
    )
    expect(lift).toBeDefined()
    expect(lift!.decls['padding-bottom']).toContain('var(--bottom-overlay-h')
    // 입력창이 화면 맨 아래(sticky bottom:0 · 100dvh 칸 끝)에 있어야 위 여백이 "배너 위"가 된다.
    expect(base?.decls.position).toBe('sticky')
    expect(base?.decls.bottom).toBe('0')
  })

  it('does not lift the home composer twice (its wrapper already stands above the banner)', () => {
    const reset = INPUT_CSS.find(
      (r) =>
        r.media.length === 0 &&
        r.selector.includes('[data-bottom-composer]') &&
        r.selector.includes('.inputArea')
    )
    expect(reset).toBeDefined()
    expect(reset!.decls['padding-bottom']).toBeDefined()
    expect(reset!.decls['padding-bottom']).not.toContain('--bottom-overlay-h')
    // 제외 규칙은 홈 래퍼의 data-bottom-composer 에 걸린다.
    expect(read('src/app/(main)/components/HomeChatInput.tsx')).toContain('data-bottom-composer=""')
  })

  it('lifts the box of the counselors, which stands at the end of a screen that does not scroll', () => {
    expect(topLevel(CHAT_CSS, '.composer')[0]?.decls['margin-bottom']).toBe(
      'var(--bottom-overlay-h, 0px)'
    )
    for (const file of [
      'src/components/destiny-map/Chat.tsx',
      'src/app/compatibility/counselor/page.tsx',
    ]) {
      expect(read(file), file).toMatch(/<Composer\b/)
    }
  })

  it('lifts it on a phone on its side too, where it sticks and a margin would do nothing', () => {
    const low = CHAT_CSS.find((r) => r.selector === '.composer' && r.media.length === 1)
    expect(low?.media).toEqual(['(max-height: 440px)'])
    expect(low?.decls).toMatchObject({ position: 'sticky', bottom: '0', 'margin-bottom': '0' })
    expect(low?.decls['padding-block']).toContain('var(--bottom-overlay-h, 0px)')
  })

  it('applies to the tarot composer (shared styles kept, not embedded)', () => {
    for (const file of ['src/components/tarot/TarotChatScreen.tsx']) {
      const src = read(file)
      const at = src.indexOf('<ChatInputArea')
      expect(at, file).toBeGreaterThan(-1)
      const props = src.slice(at, src.indexOf('/>', src.indexOf('onSend', at)))
      expect(props, file).not.toMatch(/\bembedded\b/)
      // styles 를 넘기면 공용 클래스를 통째로 펼친 위에 덧붙이기만 한다(타로 — 낮은 화면 고리). 배너 위로
      // 올라서는 규칙이 걸린 .inputArea 는 공용 그대로여야 한다.
      const styled = /\bstyles=\{(\w+)\}/.exec(props)
      if (!styled) {
        expect(props, file).not.toMatch(/\bstyles=/)
        continue
      }
      const decl = new RegExp(`const ${styled[1]}\\b[^=]*=\\s*\\{([\\s\\S]*?)\\n\\}`).exec(src)
      expect(decl, file).not.toBeNull()
      const spread = /^\s*\.\.\.(\w+),/.exec(decl![1])
      expect(spread, file).not.toBeNull()
      expect(src, file).toContain(
        `import ${spread![1]} from '@/components/destiny-map/chat-panels/ChatInputArea.module.css'`
      )
      expect(decl![1], file).not.toMatch(/\binputArea\s*:/)
    }
  })
})

describe('calendar toasts stand above the cookie banner (first visit, banner unanswered)', () => {
  // iPhone 14 · 배너 미응답에서 'Share my month' 가 공유 · 복사에 막혀 링크 알림을 띄우면, bottom:24px
  // 알림(z 70)의 주소 · 'Copy link' 가 배너(z 1000) 밑에 깔려 "Your link is ready:" 한 줄만 보였다.
  // 알림 상자 자신에 걸리는 규칙(.toast · .toastOn · .toastLink) — 안쪽 줄 · 버튼(.toastUrl 등)은 제외.
  const toastRules = CAL_CSS.filter((r) =>
    r.selectors.some((sel) => /\.toast(On|Link)?(?![\w-])/.test(sel))
  )

  it('lifts the base toast by the published overlay height, so every toast kind moves', () => {
    const base = topLevel(CAL_CSS, '.toast')[0]
    expect(base?.decls.position).toBe('fixed')
    expect(squash(base?.decls.bottom ?? '')).toBe('calc(24px+var(--bottom-overlay-h,0px))')
  })

  it('no other toast rule puts it back on the bottom strip', () => {
    // 링크 알림(.toastOn.toastLink) · 켜짐(.toastOn) · 줄인 움직임 규칙 어디서도 bottom 을 다시 정하지 않는다.
    const others = toastRules.filter((r) => !(r.media.length === 0 && r.selector === '.toast'))
    expect(others.length).toBeGreaterThan(0)
    for (const r of others) expect(r.decls.bottom, r.selector).toBeUndefined()
  })

  it('the calendar page renders that toast class', () => {
    expect(read('src/components/calendar/fortune/FortuneCalendar.tsx')).toMatch(
      /className=\{(?:`\$\{styles\.toast\} |cx\(styles\.toast,)/
    )
  })
})

describe('an open modal dialog is never covered by the cookie banner', () => {
  // 하단 카드를 숨기는 규칙 중, 열린 aria-modal 대화창에 걸리는 것.
  const stepAside = GLOBAL_CSS.filter(
    (r) =>
      r.media.length === 0 &&
      r.decls.display === 'none' &&
      /^html:has\(\[role=['"]?dialog['"]?\]\[aria-modal=['"]?true['"]?\]/.test(r.selector) &&
      r.selector.endsWith('[data-bottom-card]')
  )

  it('hides every bottom card while any aria-modal dialog is open, on every page', () => {
    expect(stepAside).toHaveLength(1)
  })

  it('does not count closed dialogs that stay mounted with `hidden`, nor the cards themselves', () => {
    const notList = stepAside[0]?.selector.match(/:not\((.*)\)\)/)?.[1] ?? ''
    // 대화창 자신이 hidden(FortuneCalendar 날짜 시트) · 조상이 hidden(ClockChoice 의 .pop) ·
    // 배너 자신(쿠키 배너도 role=dialog).
    expect(notList.split(',')).toEqual(
      expect.arrayContaining(['[hidden]', '[hidden]*', '[data-bottom-card]'])
    )
    // 닫혀 있어도 DOM 에 남는 대화창은 hidden 으로 닫혀야 위 제외에 걸린다 — 클래스로만
    // 숨기면 /calendar 에서 배너가 영영 뜨지 않는다.
    expect(read('src/components/calendar/fortune/FortuneCalendar.tsx')).toMatch(
      /aria-modal="true"[\s\S]{0,400}hidden=\{!sheetDay\}/
    )
    expect(read('src/components/calendar/fortune/ClockChoice.tsx')).toMatch(
      /hidden=\{!open\}[\s\S]{0,400}aria-modal="true"/
    )
  })

  it('covers the dialogs on the main actions — birth form and the two people of a couple chat', () => {
    const birth = read('src/app/(main)/components/BirthInfoModal.tsx')
    // 닫히면 렌더하지 않는다 → 규칙이 풀려 배너가 돌아온다.
    const closed = birth.indexOf('if (!open) return null')
    expect(closed).toBeGreaterThan(-1)
    expect(birth.indexOf('aria-modal="true"')).toBeGreaterThan(closed)

    // 상담사의 창은 모두 공용 Dialog — 닫히면 렌더하지 않는다.
    expect(read('src/components/site/Overlay.tsx')).toMatch(/role="dialog"\s+aria-modal="true"/)
    expect(read('src/components/counselor/chat/PairWindow.tsx')).toContain('<Dialog')
    expect(read('src/app/compatibility/counselor/page.tsx')).toMatch(
      /\{pairWindow && \(\s*<PairWindow/
    )
    expect(read('src/components/consent/ConsentBanner.tsx')).toContain('data-bottom-card="consent"')
  })
})

describe('the in-page birth form (cold /calendar) is never covered by the cookie banner', () => {
  // 처음 온 /calendar 는 생년월일 대화창 대신 예시 달 옆에 같은 카드를 페이지 안에 둔다(BirthInfoModal
  // inline). 1440×900 에서 배너(y761–880)가 그 카드의 Cancel · 'See my calendar'(y739–793)를 덮었다 —
  // 대화창일 땐 배너가 비켜 섰다. 같은 자리에 선 카드도 대화창처럼 하단 카드를 비키게 한다.
  const aside = GLOBAL_CSS.filter(
    (r) =>
      r.media.length === 0 &&
      r.decls.display === 'none' &&
      r.selector.startsWith('html:has([data-bottom-cards-aside]') &&
      r.selector.endsWith('[data-bottom-card]')
  )

  it('hides every bottom card while an in-page birth card is on the page, on every screen size', () => {
    expect(aside).toHaveLength(1)
    // 터치 화면 전용 · 넓은 화면 전용이 아니다(대화창 규칙과 같이 @media 밖).
    expect(aside[0].media).toEqual([])
  })

  it('does not count a card kept in the DOM with `hidden`', () => {
    const notList = aside[0]?.selector.match(/:not\((.*)\)\)/)?.[1] ?? ''
    expect(notList.split(',')).toEqual(expect.arrayContaining(['[hidden]', '[hidden]*']))
  })

  it('is set only by the inline birth card, never by the modal or the cards themselves', () => {
    const birth = read('src/app/(main)/components/BirthInfoModal.tsx')
    const inline = birth.indexOf('if (inline) {')
    const modal = birth.indexOf('aria-modal="true"')
    const marker = birth.indexOf('data-bottom-cards-aside=""')
    expect(inline).toBeGreaterThan(-1)
    // 표시는 inline 분기 안(대화창 분기보다 앞)에 한 번 — 대화창은 aria-modal 규칙이 맡는다.
    expect(marker).toBeGreaterThan(inline)
    expect(marker).toBeLessThan(modal)
    expect(birth.split('data-bottom-cards-aside=""')).toHaveLength(2)
    // 닫히면 렌더하지 않는다(if (!open) return null 이 inline 분기보다 앞) → 규칙이 풀려 배너가 돌아온다.
    const closed = birth.indexOf('if (!open) return null')
    expect(closed).toBeGreaterThan(-1)
    expect(closed).toBeLessThan(inline)
    for (const file of [
      'src/components/consent/ConsentBanner.tsx',
      'src/components/pwa/PWAInstallPrompt.tsx',
    ]) {
      expect(read(file), file).not.toContain('data-bottom-cards-aside=')
    }
  })
})

describe('home stands above the cookie banner on desktop too', () => {
  const desktop = (r: FlatRule) =>
    r.media.some((m) => /min-width:\s*768px/.test(m) && /pointer:\s*fine/.test(m))
  const maxHeight = (r: FlatRule) =>
    Math.min(...r.media.map((m) => Number(m.match(/max-height:\s*(\d+)px/)?.[1] ?? Infinity)))
  const ON_BANNER = ':global(html[data-bottom-overlay])'
  const SEEN = '.homeBodyBannerSeen'
  /** 히어로를 줄이는 데스크톱 단계 — 한 화면 홈(621px 이상)에서 배너 또는 "배너를 봤음" 에 걸린 규칙. */
  const heroSteps = HOME_CSS.filter(
    (r) =>
      desktop(r) &&
      r.media.some((m) => /min-height:\s*621px/.test(m)) &&
      !r.media.some((m) => /prefers-reduced-motion/.test(m))
  )
  /** `part`(예: '.homeOrnament')로 끝나는 선택자를 가진 단계 규칙. */
  const stepFor = (rules: FlatRule[], part: string) =>
    rules.find((r) => r.selectors.some((sel) => sel.endsWith(part)))

  it('pads the one-screen home body by the overlay height outside any media query', () => {
    const rule = topLevel(HOME_CSS, ':global(html[data-bottom-overlay]) .homeBody')[0]
    expect(rule?.decls['padding-bottom']).toContain('var(--bottom-overlay-h')
  })

  it('tightens the hero further on short desktops (up to 760px) while the banner is up', () => {
    // 1366×657(1366×768 노트북의 크롬 창) · 1280×640 에서 'Explore readings' 가 입력창 밑에
    // 깔렸다. 낮은 데스크톱 단계는 760px 까지 걸리고, 로고를 더 줄이고 입력창 안쪽 위아래
    // 여백을 뺀다 — 배너가 떠 있는 동안(과 그 뒤 같은 화면).
    const short = heroSteps.filter(
      (r) =>
        maxHeight(r) >= 720 &&
        maxHeight(r) !== Infinity &&
        r.selector.includes('html[data-bottom-overlay]')
    )
    const ornament = stepFor(short, '.homeOrnament')
    expect(parseFloat(ornament?.decls.height ?? '')).toBeLessThanOrEqual(45)
    const inner = stepFor(short, '.homeChatBarInner')
    expect(inner?.decls['padding-top']).toBe('0')
    expect(inner?.decls['padding-bottom']).toBe('0')
    const body = stepFor(short, '.homeBody')
    expect(parseFloat(body?.decls['padding-top'] ?? '')).toBeLessThan(1)
  })

  it('never changes the desktop home on a visit where no banner has shown', () => {
    // 히어로를 줄이는 데스크톱 단계의 선택자는 모두 배너(data-bottom-overlay)나 "이 화면에서 배너를
    // 봤음"(.homeBodyBannerSeen) 아래에서만 건다 — 재방문(배너 없음) 데스크톱 홈은 원래 모습 그대로.
    expect(heroSteps.length).toBeGreaterThan(0)
    for (const r of heroSteps) {
      for (const sel of r.selectors) {
        expect(sel.startsWith(ON_BANNER) || sel.includes(SEEN), sel).toBe(true)
      }
    }
  })

  it('keeps the tightened hero after the banner is answered, so only the composer moves', () => {
    // 배너에 답하는 순간 히어로가 다시 펴지면 1280×800 에서 'Explore readings' 가 y323→410,
    // 입력창이 y488→627 로 한꺼번에 밀렸다. 배너에 거는 선택자마다 같은 규칙 안에 "봤음" 짝이 있어야
    // 답한 뒤에도 같은 값이 남는다(높이 · 여백 · 간격 하나라도 빠지면 그만큼 다시 밀린다).
    const onBanner = heroSteps.filter((r) => r.selectors.some((sel) => sel.startsWith(ON_BANNER)))
    expect(onBanner.length).toBeGreaterThanOrEqual(7)
    for (const r of onBanner) {
      for (const sel of r.selectors.filter((x) => x.startsWith(ON_BANNER))) {
        const target = sel.slice(ON_BANNER.length).trim()
        const twin = target === '.homeBody' ? `.homeBody${SEEN}` : `${SEEN} ${target}`
        expect(r.selectors, `${r.media.join(' / ')} ${target}`).toContain(twin)
      }
    }
    // 클래스는 홈이 "이 화면에서 하단 안내가 한 번이라도 떴는지"로 단다.
    const page = read('src/app/(main)/MainPageClient.tsx')
    expect(page).toContain('useBottomOverlaySeen()')
    expect(page).toMatch(/styles\.homeBody\}[^`]*\?\s*styles\.homeBodyBannerSeen/)
  })

  it('slides the composer down into the place the banner leaves, and lifts it at once', () => {
    const motion = HOME_CSS.filter(
      (r) => desktop(r) && r.media.some((m) => /prefers-reduced-motion:\s*no-preference/.test(m))
    )
    const settle = motion.find((r) => r.selector === '.homeBody')
    expect(settle?.decls.transition).toMatch(/^padding-bottom\s/)
    // 전환은 바뀐 뒤 스타일을 따른다 — 배너가 뜰 때(속성이 붙은 쪽)는 전환 없음.
    const lift = motion.find((r) => r.selector === squash(`${ON_BANNER} .homeBody`))
    expect(lift?.decls.transition).toBe('none')
    // 움직임 줄이기를 켠 사람에게는 어디서도 전환을 걸지 않는다.
    const anyMotion = HOME_CSS.filter(
      (r) =>
        r.selector.includes('.homeBody') &&
        /padding-bottom/.test(r.decls.transition ?? '') &&
        !r.media.some((m) => /prefers-reduced-motion:\s*no-preference/.test(m))
    )
    expect(anyMotion).toEqual([])
  })
})

describe('short phones keep both hero buttons above the sticky composer', () => {
  const phone = HOME_CSS.filter((r) =>
    r.media.some((m) => /max-width:\s*767px\)\s*and\s*\(max-height:\s*800px/.test(m))
  )

  it('shrinks the hero and the composer padding on phones up to 800px tall', () => {
    const ornament = phone.find((r) => r.selector === '.homeOrnament')
    expect(parseFloat(ornament?.decls.height ?? '')).toBeLessThan(81)
    const inner = phone.find((r) => r.selector === '.homeChatBarInner')
    expect(inner?.decls['padding-top']).toBe('0')
    expect(inner?.decls['padding-bottom']).toBe('0')
  })

  // 같은 특이도라 소스 순서가 이긴다 — 위쪽 "Short viewports" 블록의 히어로 값이 뒤의 기본
  // 규칙에 덮여 죽어 있던 것처럼 되지 않게, 이 블록은 기본 규칙들보다 뒤에 있어야 한다.
  it('comes after the base hero rules it overrides', () => {
    for (const sel of ['.homeHero', '.homeOrnament', '.homeHeadline', '.homeChatBarInner']) {
      const baseAt = HOME_CSS.findIndex((r) => r.media.length === 0 && r.selector === sel)
      const overrideAt = HOME_CSS.findIndex((r) => phone.includes(r) && r.selector === sel)
      expect(baseAt, sel).toBeGreaterThan(-1)
      expect(overrideAt, sel).toBeGreaterThan(baseAt)
    }
  })
})
