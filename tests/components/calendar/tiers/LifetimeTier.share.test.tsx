/** What leaves the phone when somebody shares a life curve: the curve and ages, never the birth year. */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ apiFetch }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import { LifetimeTier } from '@/components/calendar/tiers/LifetimeTier'

const dump = (name: string) =>
  JSON.parse(readFileSync(`${process.cwd()}/tests/fixtures/calendar/${name}.json`, 'utf-8'))

it('sends ages under the curve and no year of birth', async () => {
  const lifetime = dump('audit-lifetime')
  const ages = Array.from({ length: 85 }, (_, age) => age)
  lifetime.lifeCurve = {
    points: ages.map((age) => ({ year: lifetime.birthYear + age, age, value: (age % 30) / 30 })),
    peaks: [],
    troughs: [],
    nowAge: 31,
    now: { slope: 'rising' },
  }
  apiFetch.mockResolvedValue({ ok: false })
  render(<LifetimeTier user={dump('audit-user').user} lifetime={lifetime} onDive={() => {}} />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Share link' }))
  })
  const [path, { body }] = apiFetch.mock.calls[0]
  expect(path).toBe('/api/life/share')
  expect(JSON.parse(body).axisLabels).toEqual(['0', '28', '56', '84'])
  expect(body).not.toContain(`${lifetime.birthYear}`)
})
