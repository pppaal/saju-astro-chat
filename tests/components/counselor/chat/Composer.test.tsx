import { fireEvent, render, screen, within } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Composer, type ComposerProps } from '@/components/counselor/chat/Composer'

const session = (status: 'authenticated' | 'unauthenticated') =>
  vi.mocked(useSession).mockReturnValue({ status, data: null, update: vi.fn() } as never)

const both = { saju: true, astro: true }

function composer(props: Partial<ComposerProps> = {}) {
  const all: ComposerProps = {
    kind: 'destiny',
    locale: 'en',
    value: '',
    onChange: vi.fn(),
    onSend: vi.fn(),
    busy: false,
    sources: both,
    onSources: vi.fn(),
    file: { name: '', reading: false, onPick: vi.fn(), onTakeOff: vi.fn() },
    onTarot: vi.fn(),
    onChart: vi.fn(),
    onFlow: vi.fn(),
    ...props,
  }
  return { ...all, ...render(<Composer {...all} />) }
}

const box = () => screen.getByRole('textbox', { name: 'Ask your question' })
const button = (name: string | RegExp) => screen.getByRole('button', { name })

/** Whether the pointer is a finger. */
const touch = (yes: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: yes && query.includes('coarse'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

beforeEach(() => {
  session('authenticated')
  touch(false)
})

describe('writing and sending', () => {
  it('sends what was typed with the button and with Enter', () => {
    const { onSend, onChange } = composer({ value: 'Will I move?' })
    fireEvent.change(box(), { target: { value: 'Will I move soon?' } })
    expect(onChange).toHaveBeenCalledWith('Will I move soon?')
    fireEvent.click(button('Send'))
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onSend).toHaveBeenCalledTimes(2)
  })

  it('Shift+Enter is a new line, and Enter that ends a Korean syllable sends nothing', () => {
    const { onSend } = composer({ value: '이직해도 될까' })
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true })
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('sends nothing while it is empty', () => {
    const { onSend } = composer({ value: '   ' })
    expect((button('Send') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('lets the next question be written while an answer comes in, but not sent', () => {
    const { onSend } = composer({ value: 'And when?', busy: true })
    expect((box() as HTMLTextAreaElement).disabled).toBe(false)
    fireEvent.click(button('Writing'))
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('leaves the focus on the button while the answer is written', () => {
    composer({ value: '', busy: true })
    const writing = button('Writing') as HTMLButtonElement
    expect(writing.disabled).toBe(false)
    expect(writing.getAttribute('aria-disabled')).toBe('true')
  })

  it('takes the keyboard on a computer, never on a phone', () => {
    const { unmount } = composer({ focusKey: 1 })
    expect(document.activeElement).toBe(box())
    unmount()
    touch(true)
    composer({ focusKey: 1 })
    expect(document.activeElement).not.toBe(box())
  })

  it('takes the keyboard only when it works: not while an earlier chat is on its way', () => {
    const { rerender, ...props } = composer({ focusKey: 1, waiting: true })
    expect(box().closest('[inert]')).not.toBeNull()
    expect(document.activeElement).toBe(document.body)
    rerender(<Composer {...props} waiting={false} />)
    expect(box().closest('[inert]')).toBeNull()
    expect(document.activeElement).toBe(box())
  })

  it('makes room for the answer on a phone, and leaves the keyboard alone on a computer', () => {
    touch(true)
    const { onSend, unmount } = composer({ value: 'When?' })
    button('Send').focus()
    fireEvent.click(button('Send'))
    expect(onSend).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(document.body)
    unmount()
    touch(false)
    composer({ value: 'When?' })
    box().focus()
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(document.activeElement).toBe(box())
  })
})

describe('what a question costs', () => {
  it('stands below the box before anything is sent, and belongs to the box', () => {
    composer()
    const cost = document.getElementById(box().getAttribute('aria-describedby') as string)
    expect(cost?.textContent).toBe('3 credits per question.')
  })

  it('tells a guest about the free start', () => {
    session('unauthenticated')
    composer()
    expect(screen.getByText('3 credits per question. First 2 free.')).toBeTruthy()
  })

  it('the note after the last free question has a place of its own above the box', () => {
    // A button is inline: right in the composer it stood at the edge of a wide screen, not above the box.
    const { container } = composer({ above: <button type="button">1 free question left</button> })
    const place = button('1 free question left').parentElement!
    expect(place.tagName).toBe('DIV')
    expect(place.parentElement).toBe(container.firstElementChild)
    expect(place.compareDocumentPosition(box())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('still says so when the connection was lost, until the next question is on its way', () => {
    const { unmount } = composer({
      offline: true,
      notice: 'Something went wrong. Please ask again.',
    })
    expect(screen.getByRole('alert').textContent).toMatch(/^We lost the connection\./)
    expect(screen.getByText(/^3 credits per question\./)).toBeTruthy()
    unmount()
    composer({ offline: true, busy: true })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

it('says in one sentence what went wrong', () => {
  composer({ notice: 'Please wait until the current reply finishes.' })
  expect(screen.getByRole('alert').textContent).toBe(
    'Please wait until the current reply finishes.'
  )
})

describe('the tools', () => {
  const open = () => {
    fireEvent.click(button('Tools'))
    return within(screen.getByRole('dialog', { name: 'Tools' }))
  }

  it('opens the cards, the chart and the calendar, and closes itself first', () => {
    const { onTarot, onChart, onFlow } = composer()
    for (const [name, use] of [
      [/^Ask the cards/, onTarot],
      [/^My chart/, onChart],
      [/^My calendar/, onFlow],
    ] as const) {
      fireEvent.click(open().getByRole('button', { name }))
      expect(use).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  })

  it('says why a tool can’t be used yet', () => {
    const { rerender, ...props } = composer({ kind: 'compat', noPeople: true, onFlow: undefined })
    const rows = open()
    for (const name of [/^Ask the cards/, /^Couple chart/]) {
      const row = rows.getByRole('button', { name }) as HTMLButtonElement
      expect(row.disabled).toBe(true)
      expect(row.textContent).toContain('Add the two of you first')
    }
    expect(rows.queryByRole('button', { name: /^My calendar/ })).toBeNull()
    rerender(<Composer {...props} noPeople={false} chartWaiting />)
    expect(rows.getByRole('button', { name: /^Couple chart/ }).textContent).toContain(
      'We’re still drawing the two charts'
    )
  })

  it('takes a file, shows its name and gives it back', () => {
    const { container, file, rerender, ...props } = composer()
    const picker = container.querySelector('input[type="file"]') as HTMLInputElement
    expect(picker.accept).toBe('.txt,.md,.csv,.pdf')
    fireEvent.change(picker, { target: { files: [new File(['x'], 'notes.txt')] } })
    expect(file.onPick).toHaveBeenCalledTimes(1)
    rerender(<Composer {...props} file={{ ...file, reading: true }} />)
    expect(screen.getByRole('status').textContent).toBe('Reading the file')
    rerender(<Composer {...props} file={{ ...file, name: 'notes.txt' }} />)
    expect(screen.getByRole('status').textContent).toBe('notes.txt goes with your question')
    fireEvent.click(button('Remove notes.txt'))
    expect(file.onTakeOff).toHaveBeenCalledTimes(1)
  })
})

describe('what an answer is read from', () => {
  it('is one choice of three, and never none', () => {
    const { onSources } = composer()
    fireEvent.click(button('What we read from: Saju and birth chart'))
    const sheet = within(screen.getByRole('dialog', { name: 'What we read from' }))
    const choices = sheet.getAllByRole('radio') as HTMLInputElement[]
    expect(choices.map((one) => one.checked)).toEqual([true, false, false])
    fireEvent.click(sheet.getByRole('radio', { name: /^Saju only/ }))
    expect(onSources).toHaveBeenLastCalledWith({ saju: true, astro: false })
    fireEvent.click(sheet.getByRole('radio', { name: /^Birth chart only/ }))
    expect(onSources).toHaveBeenLastCalledWith({ saju: false, astro: true })
    fireEvent.click(sheet.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('names Zi Wei when a birth time is known: it is read when the other two are', () => {
    const { rerender, ...props } = composer({ timeKnown: true })
    fireEvent.click(button('What we read from: Saju, birth chart and Zi Wei'))
    const sheet = within(screen.getByRole('dialog', { name: 'What we read from' }))
    expect(
      sheet.getByText('We recommend all three. When they say the same, you can trust it more.')
    ).toBeTruthy()
    expect(sheet.getAllByRole('radio', { name: /Zi Wei/ })).toHaveLength(1)
    expect(sheet.getByRole('radio', { name: /only read with the other two/ })).toBeTruthy()
    rerender(<Composer {...props} timeKnown sources={{ saju: true, astro: false }} />)
    expect(button('What we read from: Saju only')).toBeTruthy()
    rerender(<Composer {...props} timeKnown={false} />)
    expect(screen.queryByText(/Zi Wei|all three|Three/)).toBeNull()
  })

  it('names it in Korean too', () => {
    composer({ locale: 'ko', timeKnown: true })
    fireEvent.click(button('무엇으로 읽을까요: 사주, 점성, 자미두수'))
    expect(screen.getByRole('radio', { name: /^사주, 점성, 자미두수/ })).toBeTruthy()
    expect(
      screen.getByText('셋 다 보는 걸 추천해요. 셋이 같은 말을 하면 더 믿을 만해요.')
    ).toBeTruthy()
  })

  it('stands still while an answer comes in', () => {
    composer({ busy: true, sources: { saju: true, astro: false } })
    expect((button('What we read from: Saju only') as HTMLButtonElement).disabled).toBe(true)
  })
})

it('speaks Korean', () => {
  composer({ locale: 'ko', value: '이직해도 될까요?' })
  expect(screen.getByRole('textbox', { name: '질문을 적어 주세요' })).toBeTruthy()
  expect(button('보내기')).toBeTruthy()
  expect(screen.getByText('질문 1개에 3 크레딧이에요.')).toBeTruthy()
})
