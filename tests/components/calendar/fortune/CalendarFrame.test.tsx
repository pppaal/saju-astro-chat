/**
 * 달력의 틀 — 달을 계산하는 동안 먼저 보이는 화면(캘린더 속도, 2026-12).
 *  - 아는 것만 보인다: 브랜드 · 누구의 차트 · 달 이름 · 날짜 · 오늘. 표시 · 이유 · 등급은 없다.
 *  - 진짜 달력과 같은 상자(같은 CSS 모듈 클래스)와 같은 글을 써서, 달력이 와도 자리가 뛰지 않는다.
 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, vi } from 'vitest'
import CalendarFrame from '@/components/calendar/fortune/CalendarFrame'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import frameStyles from '@/components/calendar/fortune/calendarFrame.module.css'
import { makeModel } from './fixture'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}))

const model = makeModel()
const dom = (el: React.ReactElement) => {
  const root = document.createElement('div')
  root.innerHTML = renderToStaticMarkup(el)
  return root
}
const frame = dom(<CalendarFrame locale="en" todayIso={model.todayIso} who={model.who} />)
const real = dom(<FortuneCalendar model={model} counselorBirth={null} fetchParams={null} />)
const text = (root: Element, cls: string) =>
  root.querySelector(`.${cls}`)?.textContent?.replace(/\s+/g, ' ').trim()

describe('CalendarFrame', () => {
  it('says the same header, month title and weekday row as the calendar that replaces it', () => {
    for (const cls of [styles.brand, styles.who, styles.lede, styles.mtitle, styles.keyLine])
      expect(text(frame, cls), cls).toBe(text(real, cls))
    const heads = (r: Element) => [...r.querySelectorAll(`.${styles.wd}`)].map((e) => e.textContent)
    expect(heads(frame)).toEqual(heads(real))
  })

  it('keeps the place of the first line and the line under the month, without showing their words', () => {
    // 두 줄은 사람마다 다르다('… born on a Fire day …') — 틀은 자리만 잡는다.
    for (const cls of [styles.lede, styles.mnote]) {
      const line = frame.querySelector(`.${cls}`)!
      expect(line.getAttribute('aria-hidden')).toBe('true')
      expect(line.querySelector(`.${frameStyles.ghost}`)?.textContent).toBeTruthy()
    }
  })

  it('puts every day number in the same place, with today marked', () => {
    const cells = (r: Element) => [...r.querySelectorAll(`.${styles.cell}`)]
    const num = (e: Element) => e.querySelector(`.${styles.num}`)?.textContent
    expect(cells(frame).map(num)).toEqual(cells(real).map(num))
    expect(frame.querySelectorAll(`.${styles.blank}`)).toHaveLength(
      real.querySelectorAll(`.${styles.blank}`).length
    )
    const today = (r: Element) => num(r.querySelector(`.${styles.isToday}`)!)
    expect(today(frame)).toBe(today(real))
  })

  it('shows no mark, reason or button — nothing it does not know yet', () => {
    expect(frame.querySelectorAll('button, a, [data-iso], [data-k]')).toHaveLength(0)
    const grid = frame.querySelector(`.${styles.grid}`)!
    expect(grid.querySelectorAll('svg')).toHaveLength(0)
    expect(frame.querySelector(`.${styles.todayCard}`)?.textContent?.trim()).toBe('Today')
    // The place of today's small picture is kept, the picture itself is not known yet.
    expect(frame.querySelectorAll('img')).toHaveLength(0)
    expect(frame.querySelector(`.${styles.theadPic} > .${frameStyles.pic}`)).not.toBeNull()
  })

  it('tells a screen reader it is loading', () => {
    expect(frame.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(frame.querySelector('[role="status"]')?.textContent).toBe('Loading…')
  })

  it('without a day it keeps five empty rows and does not guess a date', () => {
    const blank = dom(<CalendarFrame locale="en" />)
    expect(blank.querySelectorAll(`.${styles.cell}`)).toHaveLength(35)
    expect(blank.querySelectorAll(`.${styles.num}`)).toHaveLength(0)
    expect(blank.querySelector(`.${styles.isToday}`)).toBeNull()
  })
})
