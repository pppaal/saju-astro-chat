/**
 * The main screen as it leaves the server.
 *
 * @vitest-environment node
 */
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

import { MainScreen } from '@/components/home/MainScreen'
import { I18nProvider } from '@/i18n/I18nProvider'

const page = (accountStamp: string) =>
  renderToString(
    <I18nProvider initialLocale="en">
      <MainScreen
        locale="en"
        visitor={{ signedIn: !!accountStamp, accountStamp }}
        day="2027-01-05"
        yearOpen
        nonce="abc"
      />
    </I18nProvider>
  )

describe('the main screen from the server', () => {
  it('holds both faces, so nothing is fetched and nothing moves when the face changes', () => {
    const html = page('')
    const text = html.replace(/<[^>]+>/g, '')
    expect(html).toContain('data-face="new"')
    expect(text).toContain('Add your birthday')
    expect(text).toContain('See my calendar')
    expect(text).toContain('Your birthday is saved on this device.')
  })

  it('starts with the second face for a birthday in the account, and never says which one', () => {
    expect(page('a1b2c3')).toContain('data-face="back"')
    expect(page('a1b2c3')).toContain('Birthday from your account.')
  })

  it('gives the small script the nonce of the answer, before the first band', () => {
    const html = page('')
    expect(html).toMatch(/<script nonce="abc">/)
    expect(html.indexOf('<script')).toBeLessThan(html.indexOf('<nav'))
  })
})
