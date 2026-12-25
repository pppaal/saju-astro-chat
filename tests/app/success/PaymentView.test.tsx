/** What the page after a payment says in each of its states, and where it leads. */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PaymentView } from '@/app/success/PaymentView'
import { SUCCESS_WORDS } from '@/app/success/words'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { axe } from '../../a11y/axe-helper'

const show = (props: Partial<Parameters<typeof PaymentView>[0]> = {}) =>
  render(
    <PaymentView
      locale="en"
      phase="waiting"
      pack="standard"
      credits={30}
      balance={null}
      orderRef="ABCD-EFGH-IJKL"
      receiptEmail="mia@example.com"
      returnUrl={null}
      {...props}
    />
  )
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const main = () => within(screen.getByRole('main'))
const links = () =>
  main()
    .getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')])

afterEach(cleanup)

describe('the page after a payment', () => {
  it('claims nothing while the credits are on their way', async () => {
    const { container } = show()
    expect(title()).toBe('Processing your payment')
    expect(container).not.toHaveTextContent(/went through|credits added|You have/)
    expect(screen.getByRole('status')).toHaveTextContent('within a few seconds')
    expect(links()).toEqual([['Go home', '/']])
    expect((await axe(container)).violations).toEqual([])
  })

  it('says how many came, how many there are now, and where the receipt goes', async () => {
    const { container } = show({ phase: 'arrived', balance: 52, returnUrl: '/calendar?m=2027-01' })
    expect(title()).toBe('+30 credits added to your account')
    expect(main().getByText('Your payment went through. You have 52 credits now.')).toBeVisible()
    for (const fact of ['Standard, 30 credits', 'ABCD-EFGH-IJKL', 'mia@example.com'])
      expect(main().getByText(fact)).toBeVisible()
    expect(links()).toEqual([
      ['Back to where you were', '/calendar?m=2027-01'],
      ['Go home', '/'],
    ])
    expect((await axe(container)).violations).toEqual([])
  })

  it('gives a way to write to us when it takes long, with the order number in the mail', () => {
    show({ phase: 'timeout' })
    expect(title()).toBe('Confirming your payment')
    const mail = main().getByRole('link', { name: 'Contact support' }).getAttribute('href') ?? ''
    expect(decodeURIComponent(mail)).toMatch(
      /^mailto:.+@.+subject=Payment confirmation request - ABCD-EFGH-IJKL&body=Order ref: ABCD-EFGH-IJKL/
    )
  })

  it('leaves out what it does not know', () => {
    const { container } = show({
      phase: 'arrived',
      pack: 'gold',
      credits: null,
      receiptEmail: null,
    })
    expect(title()).toBe('Payment complete')
    expect(container).not.toHaveTextContent(/Pack|Receipt|undefined|null/)
  })

  it('has a name for every pack in both languages', () => {
    for (const locale of ['en', 'ko'] as const)
      expect(Object.keys(SUCCESS_WORDS[locale].packs).sort()).toEqual(
        Object.keys(CREDIT_PACKS).sort()
      )
  })
})
