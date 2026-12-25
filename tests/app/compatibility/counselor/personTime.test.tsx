/**
 * 커플 상담 폼의 출생 시간 — 처음부터 '시간 모름'이 체크되어 시간 칸이 꺼져 있었다. 그래서 아는
 * 사람도 먼저 체크를 풀어야 적을 수 있었다. 처음에는 열려 있고, 비워 두면 '모름'으로 보내야 한다
 * (비운 시각이 실제 자정 출생으로 읽히면 안 된다).
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key, locale: 'en' }),
}))

import { useSession } from 'next-auth/react'
import { CompatPersonPickerModal } from '@/app/compatibility/counselor/CompatPersonPickerModal'

const timeBox = (i: number) => document.getElementById(`person-${i}-time`) as HTMLInputElement
const unknownBox = (i: number) => screen.getAllByLabelText(/Unknown time/)[i] as HTMLInputElement

function open() {
  const onSubmit = vi.fn()
  render(<CompatPersonPickerModal onSubmit={onSubmit} />)
  const form = document.querySelector('form') as HTMLFormElement
  for (const i of [0, 1]) {
    fireEvent.change(within(form).getAllByPlaceholderText('Name')[i], {
      target: { value: i ? 'Riley' : 'Alex' },
    })
    for (const [part, value] of [
      ['year', '1992'],
      ['month', '4'],
      ['day', '8'],
    ]) {
      fireEvent.change(document.getElementById(`person-${i}-date-${part}`) as HTMLSelectElement, {
        target: { value },
      })
    }
    fireEvent.change(document.getElementById(`person-${i}-gender`) as HTMLSelectElement, {
      target: { value: i ? 'male' : 'female' },
    })
  }
  return { onSubmit, send: () => fireEvent.submit(form) }
}

describe('birth time of the two people', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}'))
    )
    vi.mocked(useSession).mockReturnValue({
      status: 'unauthenticated',
      data: null,
      update: vi.fn(),
    } as never)
  })

  it('both time boxes can be used from the start, and what is typed is sent', () => {
    const { onSubmit, send } = open()
    for (const i of [0, 1]) {
      expect(unknownBox(i).checked).toBe(false)
      expect(timeBox(i).disabled).toBe(false)
    }
    fireEvent.change(timeBox(0), { target: { value: '09:30' } })
    send()
    const [a, b] = onSubmit.mock.calls[0][0]
    expect(a).toMatchObject({ time: '09:30', timeUnknown: false })
    // 비워 둔 두 번째 사람은 '모름' — 자정이 아니다.
    expect(b).toMatchObject({ timeUnknown: true })
  })

  it('ticking "Unknown time" and taking it back leaves an empty box, never midnight', () => {
    const { onSubmit, send } = open()
    fireEvent.click(unknownBox(0))
    expect(timeBox(0).disabled).toBe(true)
    fireEvent.click(unknownBox(0))
    expect(timeBox(0).disabled).toBe(false)
    expect(timeBox(0).value).toBe('')
    send()
    expect(onSubmit.mock.calls[0][0][0]).toMatchObject({ timeUnknown: true })
  })

  it('a real midnight birth stays midnight', () => {
    const { onSubmit, send } = open()
    fireEvent.change(timeBox(0), { target: { value: '00:00' } })
    send()
    expect(onSubmit.mock.calls[0][0][0]).toMatchObject({ time: '00:00', timeUnknown: false })
  })
})
