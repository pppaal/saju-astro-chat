/**
 * v9Fields — 출생 정보 입력칸의 v9 classes 묶음(S1b, 시안 Birth9). BirthFieldsClasses 의 모든 키를
 * 채우고(특히 checkboxLabel — 빠지면 '출생 시간을 몰라요' 가 흰 카드 위 거의 흰 글자로 돌아간다),
 * 입력 · 고르기는 16px, 테두리 · 잘못된 칸 · 잠긴 칸은 토큰만(빨강 없음).
 */
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { render, screen } from '@testing-library/react'

// useCitySearch 는 도시 JSON(16MB) · tz-lookup 을 부른다 — 칸 모양만 보므로 막는다.
const cityState = vi.hoisted(() => ({
  suggestions: [] as Array<{ name: string; country: string; lat: number; lon: number }>,
  openSug: false,
}))
vi.mock('@/hooks/calendar/useCitySearch', () => ({
  useCitySearch: () => ({
    suggestions: cityState.suggestions,
    selectedCity: null,
    openSug: cityState.openSug,
    isUserTyping: false,
    cityErr: null,
    setOpenSug: vi.fn(),
    setSelectedCity: vi.fn(),
    handleCityInputChange: vi.fn(),
    handleCitySelect: vi.fn((hit: unknown) => hit),
  }),
}))
vi.mock('@/lib/cities/formatter', () => ({
  formatCityForDropdown: (name: string, country: string) => `${name}, ${country}`,
}))

import { BirthInfoFields } from '@/components/birth/BirthInfoFields'
import {
  V9_BIRTH_FIELD_CLASSES,
  V9_BIRTH_SHEET_CLASSES,
  V9_FIELD_EXTRA,
} from '@/components/v9/v9Fields'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/v9Fields.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

/** '.a, .b { ... }' 블록에서 선택자 하나의 선언을 모은다(최상위 규칙만). */
function declsFor(selector: string): string {
  return [...CSS.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((m) =>
      m[1]
        .split(',')
        .map((x) => x.trim())
        .includes(selector)
    )
    .map((m) => m[2])
    .join(';')
}

describe('V9_BIRTH_FIELD_CLASSES', () => {
  it('BirthFieldsClasses 의 모든 키를 비지 않은 클래스로 채운다', () => {
    expect(Object.keys(V9_BIRTH_FIELD_CLASSES).sort()).toEqual(
      [
        'checkbox',
        'checkboxLabel',
        'field',
        'helper',
        'input',
        'label',
        'row',
        'suggestionItem',
        'suggestionList',
      ].sort()
    )
    for (const v of Object.values(V9_BIRTH_FIELD_CLASSES)) expect(v).toBeTruthy()
    expect(V9_FIELD_EXTRA.select).toBeTruthy()
    expect(V9_FIELD_EXTRA.error).toBeTruthy()
  })

  it('BirthInfoFields 에 넘기면 체크 줄 · 도움말 · 입력 · 고르기가 v9 클래스를 받는다', () => {
    cityState.suggestions = [{ name: 'Seoul', country: 'KR', lat: 37.5, lon: 127 }]
    cityState.openSug = true
    render(
      <BirthInfoFields
        locale="en"
        birthDate=""
        birthTime=""
        timeUnknown={false}
        gender=""
        city="Seo"
        latitude={null}
        onChange={vi.fn()}
        classes={V9_BIRTH_FIELD_CLASSES}
        idPrefix="v9"
      />
    )
    const box = screen.getByRole('checkbox', { name: "I don't know my birth time" })
    expect(box.className).toBe(V9_BIRTH_FIELD_CLASSES.checkbox)
    expect(box.closest('label')!.className).toBe(V9_BIRTH_FIELD_CLASSES.checkboxLabel)
    expect(box).toHaveAccessibleDescription(
      "We'll read your year, month and day pillars only. No hour pillar, rising sign or houses."
    )
    expect(screen.getByText(/We'll read your year, month and day pillars only/).className).toBe(
      V9_BIRTH_FIELD_CLASSES.helper
    )
    expect(screen.getByLabelText('Birth time').className).toBe(V9_BIRTH_FIELD_CLASSES.input)
    expect(screen.getByRole('combobox', { name: 'Year' }).className).toBe(
      V9_BIRTH_FIELD_CLASSES.input
    )
    expect(screen.getByRole('listbox').className).toBe(V9_BIRTH_FIELD_CLASSES.suggestionList)
    expect(screen.getByRole('button', { name: 'Seoul, KR' }).className).toBe(
      V9_BIRTH_FIELD_CLASSES.suggestionItem
    )
    cityState.suggestions = []
    cityState.openSug = false
  })
})

describe('V9_BIRTH_SHEET_CLASSES (S3 시트 모양)', () => {
  it('BirthFieldsExtraClasses 의 모든 키를 비지 않은 클래스로 채운다 — Missing 표지 = .error', () => {
    expect(Object.keys(V9_BIRTH_SHEET_CLASSES).sort()).toEqual(
      [
        'fieldset',
        'labelRow',
        'legend',
        'note',
        'quietTag',
        'segment',
        'segmentOption',
        'srOnly',
        'tag',
        'warning',
      ].sort()
    )
    for (const v of Object.values(V9_BIRTH_SHEET_CLASSES)) expect(v).toBeTruthy()
    expect(V9_BIRTH_SHEET_CLASSES.tag).toBe(V9_FIELD_EXTRA.error)
  })

  it('성별 라디오 — 숨긴 input 은 모바일 24px 최소 크기를 되돌리고, 고른 칸 = 먹 채움 + 종이색 글자', () => {
    const input = declsFor('.segmentOption input')
    expect(input).toMatch(/min-width:\s*0 !important/)
    expect(input).toMatch(/min-height:\s*0 !important/)
    expect(input).toMatch(/opacity:\s*0/)
    const on = declsFor('.segmentOption input:checked + span')
    expect(on).toMatch(/background:\s*var\(--ink\)/)
    expect(on).toMatch(/color:\s*var\(--on-dark\)/)
    expect(declsFor('.segmentOption input:focus-visible + span')).toMatch(/outline:\s*2px solid/)
    expect(declsFor('.segment[data-invalid]')).toMatch(/var\(--ink\)/)
  })

  it('조용한 표지는 --mute, 도시 경고는 먹 글자(호박색 아님)', () => {
    expect(declsFor('.quietTag')).toMatch(/color:\s*var\(--mute\)/)
    expect(declsFor('.warning')).toMatch(/color:\s*var\(--ink\)/)
    expect(declsFor('.note')).toMatch(/color:\s*var\(--body\)/)
  })
})

describe('v9Fields.module.css', () => {
  it.each(['.input', '.select', '.cityItem'])('%s — 16px(iOS 자동 확대 방지)', (sel) => {
    expect(declsFor(sel)).toMatch(/font-size:\s*16px/)
  })

  it('입력 테두리 --mute, 바탕 --surface, 글자 --ink, 자리표시자 --mute', () => {
    const input = declsFor('.input')
    expect(input).toMatch(/border:\s*1px solid var\(--mute\)/)
    expect(input).toMatch(/background-color:\s*var\(--surface\)/)
    expect(input).toMatch(/color:\s*var\(--ink\)/)
    expect(declsFor('.input::placeholder')).toMatch(/color:\s*var\(--mute\)/)
  })

  it('포커스 · 잘못된 칸은 먹 테 두 겹(빨강 아님)', () => {
    expect(declsFor('.input:focus-visible')).toMatch(/border-color:\s*var\(--ink\)/)
    expect(declsFor(".input[aria-invalid='true']")).toMatch(/border-color:\s*var\(--ink\)/)
    expect(declsFor('.error')).toMatch(/color:\s*var\(--ink\)/)
    expect(CSS).not.toMatch(/--seal|--fire/)
  })

  it('잠긴 칸 — --paper-2 · 점선 · 글자 --body(--mute 는 --paper-2 위 AA 미달)', () => {
    const off = declsFor('.input:disabled')
    expect(off).toMatch(/background-color:\s*var\(--paper-2\)/)
    expect(off).toMatch(/border-style:\s*dashed/)
    expect(off).toMatch(/color:\s*var\(--body\)/)
    expect(off).toMatch(/opacity:\s*1/)
  })

  it('체크 줄 글자는 --ink(어두운 기본 톤 회귀 방지), 도움말은 --body', () => {
    expect(declsFor('.checkboxLabel')).toMatch(/color:\s*var\(--ink\)/)
    expect(declsFor('.helper')).toMatch(/color:\s*var\(--body\)/)
  })

  it('네이티브 select 를 지킨다 — 꺾쇠는 토큰 그라디언트', () => {
    expect(declsFor('select.input')).toMatch(
      /linear-gradient\(45deg, transparent 50%, var\(--ink\)/
    )
  })
})
