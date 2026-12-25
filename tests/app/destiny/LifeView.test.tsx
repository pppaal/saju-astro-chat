import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { axe } from '../../a11y/axe-helper'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/destiny',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
const track = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: track }))
vi.mock('html-to-image', () => ({ toBlob: vi.fn(async () => new Blob(['x'])) }))

import { LifeView, type LifeViewProps } from '@/app/destiny/LifeView'
// Loaded on demand in the browser; here it is ready before the test asks for it.
import '@/components/personal/PictureWindow'
import { ToastProvider } from '@/components/ui/Toast'
import type { DestinyLifetime } from '@/types/calendar'
import { aLife, aUser } from './aLife'

configure({ asyncUtilTimeout: 5000 })

const BIRTH = {
  name: 'Mia',
  birthDate: '1990-04-08',
  birthTime: '09:30',
  birthTimeUnknown: false,
  gender: 'female' as const,
  city: 'Austin, Texas',
  timeZone: 'America/Chicago',
}
const QUERY = 'date=1990-04-08&time=09%3A30&gender=female'

const show = (life: Partial<DestinyLifetime> = {}, props: Partial<LifeViewProps> = {}) =>
  render(
    <ToastProvider>
      <LifeView
        locale="en"
        user={aUser()}
        lifetime={aLife(life)}
        birth={BIRTH}
        query={QUERY}
        nextYear={2027}
        {...props}
      />
    </ToastProvider>
  )

const part = (name: string | RegExp) => screen.getByRole('region', { name })
/** Headlines hold word joiners, so that no name breaks in two. */
const titles = (level: number) =>
  screen.getAllByRole('heading', { level }).map((h) => h.textContent?.replace(/\u2060/g, ''))

const answer = vi.fn()
beforeEach(() => {
  answer.mockReset()
  track.mockReset()
  vi.stubGlobal('fetch', answer)
  URL.createObjectURL = () => 'blob:life'
  URL.revokeObjectURL = () => {}
})
afterEach(() => vi.unstubAllGlobals())

describe('a life on one page', () => {
  it('starts with where you stand and ends with where it comes from', async () => {
    const { container } = show()
    expect(titles(1)).toEqual(['Your life on one curve'])
    expect(titles(2)).toEqual([
      'Right now, your curve is easing off',
      'Your pattern: late bloomer',
      'Ten years at a time',
      'Big turns ahead',
      'What is on your side',
      'What comes naturally',
      'This year',
      'Want to talk it through?',
      'Where this comes from',
      'Invite a friend',
    ])
    expect((await axe(container)).violations).toEqual([])
  })

  it('says the next low before the next high, because it comes first', () => {
    show()
    const rows = within(part(/Right now/)).getAllByRole('term')
    expect(rows.slice(0, 4).map((row) => row.textContent)).toEqual([
      'Your age',
      'Next dip',
      'Next high',
      'Next big turn',
    ])
    expect(screen.getByRole('img', { name: /with a mark at age 36/ })).toBeInTheDocument()
  })

  it('leads to the birthday, the calendar and the coming year', () => {
    show()
    expect(screen.getByRole('link', { name: 'Change the birthday' })).toHaveAttribute(
      'href',
      `/destiny?edit=1&${QUERY}`
    )
    const year = within(part('This year'))
    expect(year.getByRole('link', { name: /day by day/ })).toHaveAttribute('href', '/calendar')
    expect(year.getByRole('link', { name: /your 2027 start/ })).toHaveAttribute('href', '/2027')
  })

  it('is silent about the coming year while its report is not on sale', () => {
    show({}, { nextYear: null })
    expect(screen.queryByRole('link', { name: /2027/ })).toBeNull()
  })

  it('folds what is behind you, what is far ahead and what it all comes from', () => {
    const { container } = show()
    const folds = [...container.querySelectorAll('details')]
    expect(folds.map((fold) => [fold.querySelector('summary')?.textContent, fold.open])).toEqual([
      ['Every high and every dip', false],
      ['What the line is made of', false],
      ['Later in life', false],
      ['The years behind you', false],
      ['Turns behind you', false],
      ['You, by the day you were born', false],
      ['You, by your whole chart', false],
      ['What your chart has most of', false],
      ['Your chart in saju words', false],
      ['Seven points in your birth chart', false],
    ])
  })

  it('takes the person on this page along to the counselor', () => {
    show()
    const ask = within(part('Want to talk it through?'))
    const links = ask.getAllByRole('link').map((link) => link.getAttribute('href') ?? '')
    expect(links).toHaveLength(4)
    for (const href of links) expect(href).toContain('1990-04-08')
    fireEvent.click(ask.getByRole('link', { name: 'Ask the counselor' }))
    expect(track).toHaveBeenCalledWith('destiny.counselor_cta')
    fireEvent.click(ask.getByRole('link', { name: /Byeongo year/ }))
    expect(track).toHaveBeenCalledWith('destiny.counselor_question')
  })

  it('asks nobody to prepare for a high that is only the end of the line', () => {
    const { lifeCurve } = aLife()
    const end = lifeCurve!.peaks[3]
    show({ lifeCurve: { ...lifeCurve!, now: { slope: 'falling', nextPeak: end } } })
    expect(screen.queryByText(/rises toward 2080/)).toBeNull()
    expect(screen.queryByText('Next high')).toBeNull()
  })

  it('says what is missing without a birth time', () => {
    show({}, { user: aUser({ lots: undefined }), birth: { ...BIRTH, birthTimeUnknown: true } })
    expect(screen.getByText(/need your exact birth time/)).toBeInTheDocument()
    expect(screen.getByText(/Born April 8, 1990/).textContent).not.toContain('9:30')
  })

  it('spares a child the words about work and love', () => {
    show({ nowAge: 13 })
    expect(screen.queryByText('Passionate and devoted.')).toBeNull()
    expect(screen.getByText(/Work and love can wait/)).toBeInTheDocument()
  })

  it('shows where saju and the stars agree only when they do', () => {
    show({
      decadeCross: [
        {
          saju: '정재',
          sajuEn: 'Steady wealth',
          astro: '목성',
          astroEn: 'Jupiter',
          meaning: '재물이 쌓여요',
          meaningEn: 'savings grow',
          polarity: 1,
        },
      ],
    })
    expect(screen.getByRole('heading', { name: /Where both agree/ })).toBeInTheDocument()
    expect(screen.getByText('Savings grow.')).toBeInTheDocument()
  })

  it('still says something without a curve, a pattern or a plan', () => {
    show({
      lifeCurve: undefined,
      lifePattern: undefined,
      lifeStrategy: undefined,
      sibsinRadar: undefined,
      thisYear: undefined,
      milestones: [],
    })
    expect(titles(2)).toEqual([
      'The curve of your life',
      'Ten years at a time',
      'This year',
      'Want to talk it through?',
      'Where this comes from',
      'Invite a friend',
    ])
  })
})

describe('sharing a life', () => {
  it('sends the curve with ages, and neither the birthday nor its year', async () => {
    const writeText = vi.fn(async (_text: string) => undefined)
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    answer.mockResolvedValue(
      new Response(JSON.stringify({ data: { url: 'https://destinypal.com/r/abc' } }))
    )
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Share a link' }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls[0][0]).toBe(
      'My life pattern: late bloomer. What’s yours?\nhttps://destinypal.com/r/abc'
    )
    expect(track).toHaveBeenCalledWith('destiny.share_link')
    const [path, init] = answer.mock.calls[0]
    expect(path).toBe('/api/life/share')
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({ typeName: 'Late bloomer', axisLabels: ['0', '30', '60', '90'] })
    expect(body.rangeLabel).toBeUndefined()
    expect(JSON.stringify({ ...body, curve: [] })).not.toMatch(/1990|Mia|Austin/)
  })

  it('draws a picture that names nobody', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Get a picture' }))
    const sheet = await waitFor(() => {
      const found = document.querySelector('[class*="sheet"]')
      expect(found).toBeTruthy()
      return found as HTMLElement
    })
    expect(track).toHaveBeenCalledWith('destiny.share_image')
    expect(sheet.textContent).toContain('Late bloomer')
    expect(sheet.textContent).not.toMatch(/1990|Mia|Austin/)
  })
})
