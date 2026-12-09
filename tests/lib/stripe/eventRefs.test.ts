import { describe, it, expect } from 'vitest'
import { checkoutRefsForLog, readCheckoutRefs } from '@/lib/stripe/eventRefs'

describe('checkoutRefsForLog', () => {
  it('takes the session and payment intent ids from checkout events', () => {
    expect(
      checkoutRefsForLog({
        type: 'checkout.session.completed',
        data: { object: { id: 'cs_test_1', payment_intent: 'pi_test_1' } },
      })
    ).toEqual({ sessionId: 'cs_test_1', paymentIntentId: 'pi_test_1' })
    expect(
      checkoutRefsForLog({
        type: 'checkout.session.async_payment_succeeded',
        data: { object: { id: 'cs_test_2', payment_intent: { id: 'pi_test_2' } } },
      })
    ).toEqual({ sessionId: 'cs_test_2', paymentIntentId: 'pi_test_2' })
  })

  it('records nothing for other event types or odd shapes and never throws', () => {
    expect(
      checkoutRefsForLog({ type: 'charge.refunded', data: { object: { id: 'ch_1' } } })
    ).toEqual({})
    expect(
      checkoutRefsForLog({
        type: 'checkout.session.completed',
        data: { object: { id: 'cs_test_3', payment_intent: null } },
      })
    ).toEqual({ sessionId: 'cs_test_3' })
    expect(checkoutRefsForLog({ type: 'checkout.session.completed', data: null })).toEqual({})
    expect(checkoutRefsForLog({} as any)).toEqual({})
    expect(
      checkoutRefsForLog({
        type: 'checkout.session.completed',
        data: { object: { id: 42, payment_intent: 'not-a-pi' } },
      })
    ).toEqual({})
  })
})

describe('readCheckoutRefs', () => {
  it('reads back what the webhook wrote and ignores anything else', () => {
    expect(
      readCheckoutRefs({ livemode: true, sessionId: 'cs_test_1', paymentIntentId: 'pi_test_1' })
    ).toEqual({ sessionId: 'cs_test_1', paymentIntentId: 'pi_test_1' })
    expect(readCheckoutRefs({ livemode: true, error: 'P1001' })).toEqual({})
    expect(readCheckoutRefs(null)).toEqual({})
    expect(readCheckoutRefs(['cs_x'])).toEqual({})
    expect(readCheckoutRefs({ sessionId: 'user07@example.test' })).toEqual({})
  })
})
