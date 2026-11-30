/**
 * BirthGate · BirthInfoModal — 공용 생년월일 모달이 홈 CSS 와 분리된 뒤에도
 * BirthGate(캘린더·리포트 게스트)와 운명 상담사에서 같은 스타일로 뜨는지.
 *
 * 모달 스타일은 components/birth/BirthInfoModal.module.css 가 소유한다. 홈
 * 개편이 홈 CSS 모듈을 갈아엎어도 이 화면들의 오버레이·카드·iOS 16px 입력
 * 규칙이 사라지지 않게 고정한다.
 */
import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => router,
}))

// useCitySearch 는 도시 DB(fetch) + tz-lookup 을 끌어온다 — 렌더만 확인하므로 스텁.
vi.mock('@/hooks/calendar/useCitySearch', () => ({
  useCitySearch: () => ({
    suggestions: [],
    selectedCity: null,
    openSug: false,
    isUserTyping: false,
    cityErr: null,
    setOpenSug: vi.fn(),
    setSelectedCity: vi.fn(),
    handleCityInputChange: vi.fn(),
    handleCitySelect: vi.fn(),
  }),
}))

import BirthGate from '@/components/birth/BirthGate'
import BirthInfoModal from '@/components/birth/BirthInfoModal'
import styles from '@/components/birth/BirthInfoModal.module.css'

const SRC = (p: string) => join(process.cwd(), 'src', p)
const read = (p: string) => readFileSync(SRC(p), 'utf-8')

function expectModalChrome() {
  const dialog = screen.getByRole('dialog')
  expect(styles.modalOverlay).toBeTruthy()
  expect(dialog.className).toBe(styles.modalOverlay)
  expect(dialog.firstElementChild?.className).toBe(styles.modalCard)
  expect(dialog.querySelector('h2')?.className).toBe(styles.modalTitle)
  return dialog
}

describe('BirthGate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
  })

  it('shows the shared birth modal with its own overlay/card classes when nothing is stored', async () => {
    render(<BirthGate base="/calendar" locale="ko" />)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expectModalChrome()
    // 한 이름 '출생 정보'(결정 QA-5, COPY-9).
    expect(screen.getByRole('heading', { name: '출생 정보 입력' })).toBeTruthy()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('redirects with the report birth query when birth info is stored', async () => {
    window.localStorage.setItem(
      'destinypal:birthInfo:v1',
      JSON.stringify({
        birthDate: '1990-05-21',
        birthTime: '14:30',
        gender: 'female',
        savedAt: '2020-01-01T00:00:00.000Z',
      })
    )
    render(<BirthGate base="/calendar" locale="en" />)
    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1))
    const target = router.replace.mock.calls[0][0] as string
    expect(target.startsWith('/calendar?')).toBe(true)
    const p = new URLSearchParams(target.split('?')[1])
    expect(p.get('lang')).toBe('en')
    expect(p.get('date')).toBe('1990-05-21')
    expect(p.get('time')).toBe('14:30')
    expect(p.get('gender')).toBe('female')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('BirthInfoModal — destiny-counselor usage', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('the counselor page imports the shared modal from components/birth', () => {
    const page = read('app/destiny-counselor/page.tsx')
    expect(page).toMatch(/import BirthInfoModal from '@\/components\/birth\/BirthInfoModal'/)
  })

  it('renders the "view another person" variant with the same modal chrome', () => {
    render(
      <BirthInfoModal
        open
        initial={null}
        persist={false}
        startBlank
        locale="ko"
        title="다른 사람으로 보기"
        submitLabel="이 사람으로 보기"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    )
    const dialog = expectModalChrome()
    expect(screen.getByRole('heading', { name: '다른 사람으로 보기' })).toBeTruthy()
    const save = screen.getByRole('button', { name: '이 사람으로 보기' })
    expect(save.className).toBe(styles.modalSave)
    const nameInput = dialog.querySelector('#birth-info-name')
    expect(nameInput?.className).toBe(styles.modalInput)
  })

  it('renders nothing when closed', () => {
    render(<BirthInfoModal open={false} initial={null} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

// 흰 카드 위 '출생 시간을 몰라요' — 예전엔 checkboxLabel 클래스를 안 넘겨 BirthInfoFields 의
// 다크 테마 기본값(near-white 글자)이 흰 카드에 묻혔다(스크린샷 버그). 클래스 전달과 대비를 고정.
describe('BirthInfoModal — unknown-time row on the white card', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('passes the modal checkbox-label and helper classes to the shared fields (en)', () => {
    render(<BirthInfoModal open initial={null} locale="en" onClose={vi.fn()} onSaved={vi.fn()} />)
    const checkbox = screen.getByLabelText("I don't know my birth time")
    expect(styles.modalCheckboxLabel).toBeTruthy()
    expect(checkbox.closest('label')?.className).toBe(styles.modalCheckboxLabel)
    const helper = screen.getByText(
      "We'll read your year, month and day pillars only. No hour pillar, rising sign or houses."
    )
    expect(helper.className).toBe(styles.modalHelper)
    expect(checkbox).toHaveAttribute('aria-describedby', helper.id)
  })

  it('uses the Korean label and helper (ko)', () => {
    render(<BirthInfoModal open initial={null} locale="ko" onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.getByLabelText('출생 시간을 몰라요').closest('label')?.className).toBe(
      styles.modalCheckboxLabel
    )
    expect(
      screen.getByText('연·월·일 세 기둥만 읽어요. 시주, 상승궁, 하우스는 읽지 않아요.').className
    ).toBe(styles.modalHelper)
  })

  it('label and helper text reach WCAG AA (4.5:1) on the white card', () => {
    const css = read('components/birth/BirthInfoModal.module.css')
    const globals = read('app/globals.css')
    const ruleColor = (cls: string, prop = 'color') => {
      const body = css.match(new RegExp(`\\.${cls}\\s*\\{([^}]*)\\}`))?.[1] ?? ''
      return body.match(new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+);`))?.[1].trim()
    }
    const resolve = (v: string | undefined): string => {
      const ref = v?.match(/^var\((--[a-z0-9-]+)\)$/)
      if (!ref) return v ?? ''
      const def = globals.match(new RegExp(`${ref[1]}:\\s*([^;]+);`))?.[1].trim()
      return resolve(def)
    }
    const lum = (hex: string) => {
      const m = hex.match(/^#([0-9a-f]{6})$/i)
      if (!m) throw new Error(`expected an opaque #rrggbb colour, got ${hex}`)
      const n = parseInt(m[1], 16)
      const lin = (c: number) => {
        const x = c / 255
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
    }
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
      return (hi + 0.05) / (lo + 0.05)
    }
    const card = resolve(ruleColor('modalCard', 'background'))
    expect(card.toLowerCase()).toBe('#ffffff')
    for (const cls of ['modalCheckboxLabel', 'modalHelper']) {
      const fg = resolve(ruleColor(cls))
      expect(ratio(fg, card), `${cls} ${fg} on ${card}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('styles the city suggestion list for the white card too', () => {
    const css = read('components/birth/BirthInfoModal.module.css')
    for (const cls of ['modalSuggestionList', 'modalSuggestionItem']) {
      expect(css).toMatch(new RegExp(`\\.${cls}\\s*\\{`))
    }
    const modal = read('components/birth/BirthInfoModal.tsx')
    expect(modal).toContain('suggestionList: styles.modalSuggestionList')
    expect(modal).toContain('suggestionItem: styles.modalSuggestionItem')
  })
})

describe('BirthInfoModal.module.css', () => {
  const css = read('components/birth/BirthInfoModal.module.css')

  it('owns the overlay, card and action classes', () => {
    for (const cls of [
      'modalOverlay',
      'modalCard',
      'modalTitle',
      'modalInput',
      'modalSave',
      'modalCancel',
      'modalDelete',
      'modalLoadList',
    ]) {
      expect(css).toMatch(new RegExp(`\\.${cls}\\s*\\{`))
    }
  })

  it('keeps the iOS 16px rule on its own input and buttons (no Safari zoom-in on focus)', () => {
    const rule = css.match(/\.modalInput,[\s\S]*?\{\s*font-size:\s*16px !important;\s*\}/)
    expect(rule).not.toBeNull()
    const selectors = rule![0]
    for (const sel of ['.modalCancel', '.modalSave']) {
      expect(selectors).toContain(sel)
    }
  })

  // webpack(next dev --webpack)의 CSS 모듈은 지역 클래스 없는 선택자를 '불순'으로
  // 거부한다. 화면 전체 input 16px 규칙은 globals.css 가 소유한다.
  it('has no pure-global selectors (webpack CSS modules reject them)', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rules).not.toMatch(/(^|[,}])\s*:global\(/m)
  })

  it('globals.css owns the page-wide iOS 16px input rule', () => {
    const globals = read('app/globals.css')
    const rule = globals.match(
      /input\[type='text'\],[\s\S]*?\{\s*font-size:\s*16px !important;\s*\}/
    )
    expect(rule).not.toBeNull()
    for (const sel of [
      "input[type='email']",
      "input[type='number']",
      "input[type='tel']",
      "input[type='date']",
      "input[type='time']",
      'textarea',
      'select',
    ]) {
      expect(rule![0]).toContain(sel)
    }
  })
})
