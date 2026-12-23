/** From a result to a friend or to the counselor: the link, the picture, the invite, the first question. */
import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveBirthInfo } from '@/app/(main)/birthInfoStorage'
import { AskCounselor } from '@/components/personal/AskCounselor'
import { InviteFriend } from '@/components/personal/InviteFriend'
import '@/components/personal/PictureWindow'
import { SharePicture } from '@/components/personal/SharePicture'
import { ShareResult, type ShareResultProps } from '@/components/personal/ShareResult'
import '@/components/site/QuestionWindow'
import { Toasts } from '@/components/site/Toast'
import { ToastProvider } from '@/components/ui/Toast'
import { axe } from '../../a11y/axe-helper'

configure({ asyncUtilTimeout: 5000 })

const session = vi.hoisted(() => ({ status: 'unauthenticated' }))
const track = vi.hoisted(() => vi.fn())
const toBlob = vi.hoisted(() => vi.fn())
const showLogin = vi.hoisted(() => vi.fn())
vi.mock('next-auth/react', () => ({ useSession: () => session }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: track }))
vi.mock('@/lib/metrics/trackFunnel.client', () => ({ trackFunnel: track }))
vi.mock('html-to-image', () => ({ toBlob }))
vi.mock('@/contexts/LoginModalContext', async (original) => ({
  ...(await original<object>()),
  useOptionalLoginModal: () => ({ showLogin }),
}))

const URL_BACK = 'https://destinypal.com/r/abc'
const answer = (body: unknown, ok = true) =>
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify(body), { status: ok ? 200 : 500 }))
const around = (ui: ReactElement) => (
  <ToastProvider>
    {ui}
    <Toasts locale="en" />
  </ToastProvider>
)
const show = (ui: ReactElement) => render(around(ui))
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const says = (text: string) =>
  waitFor(() => expect(screen.getByRole('region', { name: 'Messages' })).toHaveTextContent(text))
/** A phone hands things over itself; a computer mostly can't. */
const phone = (share: unknown) =>
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
const copied = vi.fn().mockResolvedValue(undefined)

const RESULT: ShareResultProps = {
  locale: 'en',
  kind: 'report',
  text: 'What’s your friend’s type?',
  link: {
    path: '/api/report/share',
    body: { typeName: 'Balanced · Trailblazer' },
    title: 'My type',
    text: 'You grow upward.',
    event: 'destiny.share_link',
  },
  picture: {
    file: 'destinypal-type.png',
    title: 'My type',
    text: 'You grow upward.',
    event: 'integrated_report.share_clicked',
    draw: (form) => (
      <SharePicture
        tall={form === 'tall'}
        label="My type"
        title="Trailblazer"
        art="sprout"
        who={form === 'square' ? 'Mia, April 8, 1992' : undefined}
        invite="What’s your type?"
      >
        <p>You grow upward.</p>
      </SharePicture>
    ),
  },
}

beforeEach(() => {
  session.status = 'unauthenticated'
  localStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal('fetch', vi.fn())
  URL.createObjectURL = vi.fn(() => 'blob:picture')
  URL.revokeObjectURL = vi.fn()
  toBlob.mockResolvedValue(new Blob(['x'], { type: 'image/png' }))
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: copied },
    configurable: true,
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'share')
})

describe('a link', () => {
  it('is made by the server from the body and handed to the phone', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    phone(share)
    answer({ data: { url: URL_BACK } })
    const { container } = show(<ShareResult {...RESULT} />)
    expect((await axe(container)).violations).toEqual([])
    press('Share a link')
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({
        title: 'My type',
        text: 'You grow upward.',
        url: URL_BACK,
      })
    )
    const [path, init] = vi.mocked(fetch).mock.calls[0]
    expect(path).toBe('/api/report/share')
    expect(JSON.parse(String(init?.body))).toEqual({ typeName: 'Balanced · Trailblazer' })
    expect(track.mock.calls).toEqual([['destiny.share_link']])
  })

  it('is copied where nothing can be handed over, with the sentence when that is wanted', async () => {
    answer({ data: { url: URL_BACK } })
    const { rerender } = show(<ShareResult {...RESULT} />)
    press('Share a link')
    await says('Link copied')
    expect(copied).toHaveBeenLastCalledWith(URL_BACK)
    answer({ data: { url: URL_BACK } })
    rerender(around(<ShareResult {...RESULT} link={{ ...RESULT.link, withText: true }} />))
    press('Share a link')
    await waitFor(() => expect(copied).toHaveBeenLastCalledWith(`You grow upward.\n${URL_BACK}`))
  })

  // Safari shares and copies only right after a tap. While the link was made, that tap got too old.
  const tooLate = () => Object.assign(new Error('x'), { name: 'NotAllowedError' })

  it('waits for the next tap where the first one is too old by now', async () => {
    const share = vi.fn().mockRejectedValueOnce(tooLate()).mockResolvedValue(undefined)
    phone(share)
    copied.mockRejectedValueOnce(tooLate())
    answer({ data: { url: URL_BACK } })
    show(<ShareResult {...RESULT} />)
    press('Share a link')
    const box = await screen.findByRole('dialog', { name: 'Your link is ready' })
    expect(box).toHaveTextContent(URL_BACK)
    press('Send the link')
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2))
    expect(share.mock.calls[1]).toEqual(share.mock.calls[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('stands there to be copied by hand where the browser allows nothing', async () => {
    copied.mockRejectedValueOnce(tooLate()).mockRejectedValueOnce(tooLate())
    answer({ data: { url: URL_BACK } })
    show(<ShareResult {...RESULT} />)
    press('Share a link')
    fireEvent.click(await screen.findByRole('button', { name: 'Copy the link' }))
    expect(await screen.findByRole('dialog', { name: 'Copy this link' })).toHaveTextContent(
      URL_BACK
    )
  })

  it('says so when it could not be made, and the button works again', async () => {
    answer({}, false)
    show(<ShareResult {...RESULT} />)
    press('Share a link')
    await says('We couldn’t make the link')
    expect(screen.getByRole('button', { name: 'Share a link' })).toBeEnabled()
  })

  it('keeps quiet when somebody changes their mind', async () => {
    phone(vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' })))
    answer({ data: { url: URL_BACK } })
    show(<ShareResult {...RESULT} />)
    press('Share a link')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Share a link' })).toBeEnabled())
    expect(copied).not.toHaveBeenCalled()
  })
})

describe('a picture', () => {
  it('is drawn square, then tall without name and birthday, and saved under its name', async () => {
    const names: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      names.push(this.download)
    })
    show(<ShareResult {...RESULT} />)
    press('Get a picture')
    const box = await screen.findByRole('dialog', { name: 'Your picture' })
    expect(await within(box).findByRole('img', { name: 'The picture you can share' })).toBeVisible()
    expect(toBlob.mock.lastCall?.[0].textContent).toContain('Mia, April 8, 1992')
    expect(toBlob.mock.lastCall?.[1]).toMatchObject({ width: 1080, height: 1080 })
    press('Save the picture')
    press('Tall, for stories')
    await waitFor(() => expect(toBlob).toHaveBeenCalledTimes(2))
    expect(toBlob.mock.lastCall?.[0].textContent).not.toMatch(/Mia|1992/)
    expect(toBlob.mock.lastCall?.[1]).toMatchObject({ width: 1080, height: 1920 })
    await within(box).findByRole('img', { name: 'The picture you can share' })
    press('Save the picture')
    expect(names[0]).toBe('destinypal-type.png')
    expect(names[1]).toMatch(/^destinypal-report-story-\d+\.png$/)
    expect(track.mock.calls).toEqual([['integrated_report.share_clicked']])
    expect((await axe(box)).violations).toEqual([])
  })

  it('can be tried again', async () => {
    toBlob.mockRejectedValueOnce(new Error('no'))
    show(<ShareResult {...RESULT} />)
    press('Get a picture')
    expect(await screen.findByText(/We couldn’t draw the picture/)).toHaveRole('status')
    press('Try again')
    expect(await screen.findByRole('img', { name: 'The picture you can share' })).toBeVisible()
  })
})

describe('an invite', () => {
  it('asks a guest to sign in and brings them back to this very page', () => {
    show(<InviteFriend locale="en" />)
    press('Sign in to get your link')
    expect(showLogin).toHaveBeenCalledWith(window.location.pathname + window.location.search)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('gives a member their own link', async () => {
    session.status = 'authenticated'
    answer({ data: { referralUrl: 'https://destinypal.com/?ref=MIA' } })
    show(<InviteFriend locale="en" />)
    press('Get your invite link')
    await says('Your invite link is copied')
    expect(copied).toHaveBeenCalledWith('https://destinypal.com/?ref=MIA')
    expect(track).toHaveBeenCalledWith('referral.invite_clicked')
  })
})

describe('asking the counselor', () => {
  const ask = () =>
    new URL(
      screen.getByRole('link', { name: 'Ask the counselor' }).getAttribute('href') ?? '',
      'https://x'
    )

  it('takes the birthday of this device along, or the one of the page', () => {
    saveBirthInfo({
      birthDate: '1990-05-15',
      birthTime: '14:30',
      birthTimeUnknown: false,
      gender: 'male',
    })
    const props = { locale: 'en', question: 'What first?', event: 'destiny.counselor_cta' } as const
    const { unmount } = show(<AskCounselor {...props} />)
    expect(ask().search).toContain('1990-05-15')
    expect(ask().searchParams.get('q')).toBe('What first?')
    unmount()
    show(
      <AskCounselor
        {...props}
        birth={{
          birthDate: '1992-04-08',
          birthTime: '12:00',
          birthTimeUnknown: true,
          gender: 'female',
        }}
      />
    )
    expect(ask().search).toContain('1992-04-08')
    expect(ask().search).not.toContain('1990-05-15')
  })

  it('says what it costs, and puts a suggested question only into the box', async () => {
    const { container } = show(
      <AskCounselor
        locale="en"
        question="What first?"
        event="destiny.counselor_cta"
        suggestionEvent="destiny.counselor_question"
        suggestions={[
          { id: 'turn', text: { en: 'What happens at 34?', ko: '34살에 뭐가 있어요?' } },
        ]}
      />
    )
    expect(screen.getByText(/Uses credits/)).toBeVisible()
    expect(screen.getByTestId('counselor-free-line')).not.toBeEmptyDOMElement()
    const question = screen.getByRole('link', { name: 'What happens at 34?' })
    expect(question.getAttribute('href')).not.toContain('q=')
    expect(question.getAttribute('href')).toContain('What+happens'.replace('+', '%20'))
    question.addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(question)
    expect(track.mock.calls).toEqual([['destiny.counselor_question']])
    expect((await axe(container)).violations).toEqual([])
  })
})
