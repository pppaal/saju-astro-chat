/**
 * BirthGate · BirthInfoModal — 공용 출생 정보 시트(S3, v9 V9Sheet)가 BirthGate(캘린더 · 운명 ·
 * 리포트 손님)와 운명 상담사(다른 사람으로 보기)에서 같은 v9 시트로 뜨는지.
 *
 * 껍데기는 V9Sheet(document.body 포털 + V9Scope), 입력칸은 v9Fields, 몸통 배치는
 * components/birth/BirthInfoModal.module.css 가 소유한다. 시트 동작(빠진 칸 · 저장 규약 · 기둥 자리)은
 * BirthInfoModal.v9.test.tsx 가 본다. 여기선 여는 쪽(BirthGate · 상담사)과 CSS 규칙(16px · backdrop-filter
 * 없음 · 토큰만)을 고정한다.
 */
import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
import { V9_BIRTH_FIELD_CLASSES } from '@/components/v9/v9Fields'

const SRC = (p: string) => join(process.cwd(), 'src', p)
const read = (p: string) => readFileSync(SRC(p), 'utf-8')

/** v9 시트 껍데기 — body 포털의 V9Scope 안, role=dialog aria-modal, 막기 아님(닫기 단추). */
function expectSheetChrome() {
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveAttribute('aria-modal', 'true')
  expect(dialog).toHaveAttribute('data-testid', 'birth-sheet')
  expect(dialog.hasAttribute('data-blocking')).toBe(false)
  expect(dialog.closest('[data-v9-scope]')).not.toBeNull()
  expect(dialog.closest('[data-v9-scope]')?.parentElement).toBe(document.body)
  return dialog
}

describe('BirthGate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
  })

  it('opens the shared v9 birth sheet when nothing is stored', async () => {
    render(<BirthGate base="/calendar" locale="ko" />)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    const dialog = expectSheetChrome()
    // BirthGate 의 제목 · 저장 단추(한 이름 '출생 정보' — 결정 QA-5, COPY-9).
    expect(screen.getByRole('heading', { name: '출생 정보 입력' })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: '입력하고 보기' })).toBeTruthy()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('Esc and Cancel go home (onClose → router.push("/"))', async () => {
    render(<BirthGate base="/destiny" locale="en" />)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(router.push).toHaveBeenCalledWith('/')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(router.push).toHaveBeenCalledTimes(2)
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

  it('renders the "view another person" variant in the same v9 sheet (not saved)', () => {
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
    const dialog = expectSheetChrome()
    expect(screen.getByRole('heading', { name: '다른 사람으로 보기' })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: '이 사람으로 보기' })).toBeTruthy()
    // 임시 조회 — 내 프로필에 저장하지 않는다고 머리 줄 · 설명이 말한다.
    expect(dialog.textContent).toContain('저장하지 않아요')
    expect(dialog).toHaveAccessibleDescription(/내 프로필에는 저장하지 않아요/)
    const nameInput = dialog.querySelector('#birth-info-name')
    expect(nameInput?.className).toBe(V9_BIRTH_FIELD_CLASSES.input)
    // 빈 폼(startBlank) — 저장된 내 정보로 채우지 않는다.
    expect((nameInput as HTMLInputElement).value).toBe('')
  })

  it('renders nothing when closed', () => {
    render(<BirthInfoModal open={false} initial={null} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

// '출생 시간을 몰라요' — S0b 는 흰 카드용 체크 줄 클래스를 넘겨 대비를 고쳤다. v9 시트는 v9Fields 의
// 체크 줄 · 도움말 클래스를 넘긴다(빠뜨리면 어두운 기본 톤 near-white 글자로 돌아간다).
describe('BirthInfoModal — unknown-time row in the v9 sheet', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('passes the v9 checkbox-label and helper classes to the shared fields (en)', () => {
    render(<BirthInfoModal open initial={null} locale="en" onClose={vi.fn()} onSaved={vi.fn()} />)
    const checkbox = screen.getByLabelText("I don't know my birth time")
    expect(checkbox.closest('label')?.className).toBe(V9_BIRTH_FIELD_CLASSES.checkboxLabel)
    const helper = screen.getByText(
      "We'll read your year, month and day pillars only. No hour pillar, rising sign or houses."
    )
    expect(helper.className).toBe(V9_BIRTH_FIELD_CLASSES.helper)
    expect(checkbox).toHaveAttribute('aria-describedby', helper.id)
  })

  it('uses the Korean label and helper (ko)', () => {
    render(<BirthInfoModal open initial={null} locale="ko" onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.getByLabelText('출생 시간을 몰라요').closest('label')?.className).toBe(
      V9_BIRTH_FIELD_CLASSES.checkboxLabel
    )
    expect(
      screen.getByText('연·월·일 세 기둥만 읽어요. 시주, 상승궁, 하우스는 읽지 않아요.').className
    ).toBe(V9_BIRTH_FIELD_CLASSES.helper)
  })

  it('passes the v9 city-list classes too (in-flow list, not the dark default)', () => {
    const modal = read('components/birth/BirthInfoModal.tsx')
    expect(modal).toMatch(/V9_BIRTH_FIELD_CLASSES/)
    expect(modal).toMatch(/classes=\{FIELD_CLASSES\}/)
    expect(V9_BIRTH_FIELD_CLASSES.suggestionList).toBeTruthy()
    expect(V9_BIRTH_FIELD_CLASSES.suggestionItem).toBeTruthy()
  })
})

describe('BirthInfoModal.module.css', () => {
  const css = read('components/birth/BirthInfoModal.module.css')
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')

  it('owns the sheet body classes (sub, pillar slots, footer actions)', () => {
    for (const cls of [
      'sub',
      'body',
      'slots',
      'slot',
      'slotBox',
      'foot',
      'actions',
      'cancel',
      'save',
    ]) {
      expect(css).toMatch(new RegExp(`\\.${cls}\\b[^{]*\\{`))
    }
  })

  // iOS Safari 는 backdrop-filter 조상 안의 네이티브 <select> picker 를 열지 않는다(생년월일 탭 무반응).
  it('no backdrop-filter on the sheet, its scrim or the body', () => {
    expect(rules).not.toMatch(/backdrop-filter/)
    const sheetCss = read('components/v9/V9Sheet.module.css').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(sheetCss).not.toMatch(/backdrop-filter/)
  })

  it('v9 tokens only — no raw hex/rgb colour, no red (--seal)', () => {
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(rules).not.toMatch(/\brgba?\(/i)
    expect(rules).not.toMatch(/--seal|--fire/)
  })

  // webpack(next dev --webpack)의 CSS 모듈은 지역 클래스 없는 선택자를 '불순'으로
  // 거부한다. 화면 전체 input 16px 규칙은 globals.css 가 소유한다.
  it('has no pure-global selectors (webpack CSS modules reject them)', () => {
    expect(rules).not.toMatch(/(^|[,}])\s*:global\(/m)
  })

  it('inputs, selects and buttons in the sheet are 16px (no Safari zoom-in on focus)', () => {
    const fields = read('components/v9/v9Fields.module.css')
    expect(fields).toMatch(/\.input,\s*\.select\s*\{[^}]*font-size:\s*16px/)
    const button = read('components/v9/V9Button.module.css')
    for (const v of ['dark', 'line']) {
      expect(button).toMatch(new RegExp(`\\.${v}\\s*\\{[^}]*font-size:\\s*16px`))
    }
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
