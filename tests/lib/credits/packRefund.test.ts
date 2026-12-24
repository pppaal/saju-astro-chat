/**
 * packRefund — 팩 환불을 Stripe 에 보내고, 답이 애매하면 실제 환불을 찾아본다.
 *
 * 지키는 것:
 *  - 금액을 계산하지 않는다(amount 를 보내지 않으면 Stripe 가 결제 전액을 돌려준다).
 *  - 같은 팩은 언제나 같은 멱등키·같은 내용.
 *  - 'refused' 는 돈이 안 움직인 게 확실할 때만. 모르면 'unknown'.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import Stripe from 'stripe'

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: { creditTransaction: { findMany: vi.fn() } } }))

import { findOpenRefundClaim, sendPackRefund } from '@/lib/credits/packRefund'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'

const PACK = { purchaseId: 'pack-1', paymentId: 'pi_1' }

function refund(over: Record<string, unknown> = {}) {
  return {
    id: 're_1',
    object: 'refund',
    status: 'succeeded',
    amount: 999,
    currency: 'usd',
    charge: { id: 'ch_1', amount: 999, currency: 'usd' },
    metadata: { type: 'credit_pack', purchaseId: 'pack-1' },
    ...over,
  }
}

type RawError = ConstructorParameters<typeof Stripe.errors.StripeError>[0]
const raw = (over: Partial<RawError>) => ({ message: 'x', ...over }) as RawError
const badRequest = (code?: string) =>
  new Stripe.errors.StripeInvalidRequestError(
    raw({ type: 'invalid_request_error', statusCode: 400, code })
  )
const connectionLost = () =>
  new Stripe.errors.StripeConnectionError(raw({ type: 'api_error', message: 'socket hang up' }))
const serverError = () =>
  new Stripe.errors.StripeAPIError(raw({ type: 'api_error', statusCode: 500 }))
const keyInUse = () =>
  new Stripe.errors.StripeInvalidRequestError(
    raw({ type: 'invalid_request_error', statusCode: 409, code: 'idempotency_key_in_use' })
  )
const otherParameters = () =>
  new Stripe.errors.StripeIdempotencyError(raw({ type: 'idempotency_error', statusCode: 400 }))

const create = vi.fn()
const list = vi.fn()
const stripe = { refunds: { create, list } } as unknown as Stripe
const send = (options?: { lookFirst?: boolean }) => sendPackRefund(stripe, PACK, options)

beforeEach(() => {
  vi.resetAllMocks()
  list.mockResolvedValue({ data: [] })
})

describe('sendPackRefund — 결제 전액', () => {
  it('금액을 정하지 않고 결제를 통째로 돌려준다, 멱등키는 팩에 고정', async () => {
    create.mockResolvedValue(refund())
    await send()

    expect(create).toHaveBeenCalledTimes(1)
    const [params, options] = create.mock.calls[0]
    expect(params).toMatchObject({
      payment_intent: 'pi_1',
      reason: 'requested_by_customer',
      metadata: { type: 'credit_pack', purchaseId: 'pack-1' },
    })
    expect(params).not.toHaveProperty('amount')
    expect(options).toEqual({ idempotencyKey: 'refund_pack_pack-1' })
    expect(list).not.toHaveBeenCalled()
  })

  it('Stripe 가 말한 금액과 통화를 그대로 돌려준다', async () => {
    create.mockResolvedValue(refund())
    expect(await send()).toEqual({
      status: 'refunded',
      refundId: 're_1',
      refunded: { amount: 999, currency: 'usd' },
      charged: { amount: 999, currency: 'usd' },
      shown: { amount: 999, currency: 'usd' },
    })
  })

  it('손님이 자기 나라 돈으로 냈으면 그 금액을 보여 준다', async () => {
    create.mockResolvedValue(
      refund({ presentment_details: { presentment_amount: 5900, presentment_currency: 'krw' } })
    )
    expect(await send()).toMatchObject({
      refunded: { amount: 999, currency: 'usd' },
      shown: { amount: 5900, currency: 'krw' },
    })
  })

  it('아직 처리 중(pending)인 환불도 환불이다', async () => {
    create.mockResolvedValue(refund({ status: 'pending' }))
    expect(await send()).toMatchObject({ status: 'refunded', refundId: 're_1' })
  })

  it.each(['failed', 'canceled'])('상태가 %s 면 돈이 안 나갔다', async (status) => {
    create.mockResolvedValue(refund({ status }))
    expect(await send()).toEqual({ status: 'refused' })
  })
})

describe('sendPackRefund — Stripe 가 분명히 거절', () => {
  it.each([
    ['잘못된 요청', badRequest('charge_disputed')],
    ['키 권한', new Stripe.errors.StripeAuthenticationError(raw({ statusCode: 401 }))],
    ['너무 잦은 요청', new Stripe.errors.StripeRateLimitError(raw({ statusCode: 429 }))],
  ])('%s → refused, 찾아보지 않는다', async (_name, error) => {
    create.mockRejectedValue(error)
    expect(await send()).toEqual({ status: 'refused' })
    expect(create).toHaveBeenCalledTimes(1)
    expect(list).not.toHaveBeenCalled()
  })

  it('이미 환불된 결제면 그 환불을 찾아 환불로 답한다', async () => {
    create.mockRejectedValue(badRequest('charge_already_refunded'))
    list.mockResolvedValue({ data: [refund({ id: 're_dashboard', metadata: {} })] })
    expect(await send()).toMatchObject({ status: 'refunded', refundId: 're_dashboard' })
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('이미 환불됐다는데 찾을 수 없으면 모른다고 한다', async () => {
    create.mockRejectedValue(badRequest('charge_already_refunded'))
    list.mockRejectedValue(connectionLost())
    expect(await send()).toEqual({ status: 'unknown' })
  })
})

describe('sendPackRefund — 답이 애매할 때', () => {
  it.each([
    ['연결 끊김', connectionLost()],
    ['Stripe 쪽 오류', serverError()],
    ['같은 키를 처리 중', keyInUse()],
    [
      '다른 요청이 결제를 잡고 있음',
      new Stripe.errors.StripeRateLimitError(raw({ statusCode: 429, code: 'lock_timeout' })),
    ],
    ['알 수 없는 오류', new Error('boom')],
  ])('%s: 이미 나간 환불을 찾으면 환불로 답한다', async (_name, error) => {
    create.mockRejectedValue(error)
    list.mockResolvedValue({ data: [refund()] })
    expect(await send()).toMatchObject({ status: 'refunded', refundId: 're_1' })
    expect(create).toHaveBeenCalledTimes(1)
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ payment_intent: 'pi_1' }))
  })

  it('아직 없으면 같은 키로 한 번 더 보낸다', async () => {
    create.mockRejectedValueOnce(connectionLost()).mockResolvedValueOnce(refund())
    expect(await send()).toMatchObject({ status: 'refunded' })
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0])
  })

  it('두 번째에 분명히 거절하면 refused', async () => {
    create.mockRejectedValueOnce(connectionLost()).mockRejectedValueOnce(badRequest())
    expect(await send()).toEqual({ status: 'refused' })
  })

  it('두 번 다 애매하면 unknown — 아직 처리 중일 수 있다. 사람에게 알린다', async () => {
    create.mockRejectedValue(connectionLost())
    expect(await send()).toEqual({ status: 'unknown' })
    expect(create).toHaveBeenCalledTimes(2)
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('찾아볼 수도 없으면 unknown', async () => {
    create.mockRejectedValue(serverError())
    list.mockRejectedValue(connectionLost())
    expect(await send()).toEqual({ status: 'unknown' })
  })

  it('다른 사람이 한 부분 환불이나 실패한 환불을 우리 환불로 세지 않는다', async () => {
    create.mockRejectedValueOnce(connectionLost()).mockResolvedValueOnce(refund({ id: 're_new' }))
    list.mockResolvedValue({
      data: [refund({ id: 're_part', metadata: {} }), refund({ id: 're_bad', status: 'failed' })],
    })
    expect(await send()).toMatchObject({ refundId: 're_new' })
  })

  it('같은 키가 예전에 다른 내용으로 쓰였으면: 그 환불을 찾고, 없으면 refused', async () => {
    create.mockRejectedValue(otherParameters())
    list.mockResolvedValueOnce({ data: [refund({ amount: 940 })] })
    expect(await send()).toMatchObject({
      status: 'refunded',
      refunded: { amount: 940, currency: 'usd' },
    })

    list.mockResolvedValueOnce({ data: [] })
    expect(await send()).toEqual({ status: 'refused' })
  })
})

describe('sendPackRefund — 끝나지 않은 환불을 이어서', () => {
  it('먼저 찾아보고, 있으면 새로 보내지 않는다', async () => {
    list.mockResolvedValue({ data: [refund()] })
    expect(await send({ lookFirst: true })).toMatchObject({ status: 'refunded', refundId: 're_1' })
    expect(create).not.toHaveBeenCalled()
  })

  it('없으면 같은 키로 보낸다', async () => {
    create.mockResolvedValue(refund())
    expect(await send({ lookFirst: true })).toMatchObject({ status: 'refunded' })
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('다른 데서 한 부분 환불은 끝난 환불이 아니다 — 나머지를 보낸다', async () => {
    list.mockResolvedValue({ data: [refund({ id: 're_part', metadata: {} })] })
    create.mockResolvedValue(refund({ id: 're_rest' }))
    expect(await send({ lookFirst: true })).toMatchObject({ refundId: 're_rest' })
  })

  it('Stripe 가 거절해도 unknown — 거둔 크레딧을 되돌리는 건 처음 시도한 요청뿐이다', async () => {
    create.mockRejectedValue(badRequest('charge_disputed'))
    expect(await send({ lookFirst: true })).toEqual({ status: 'unknown' })
  })

  it('찾아볼 수 없으면 보내지 않고 unknown', async () => {
    list.mockRejectedValue(connectionLost())
    expect(await send({ lookFirst: true })).toEqual({ status: 'unknown' })
    expect(create).not.toHaveBeenCalled()
  })
})

describe('findOpenRefundClaim', () => {
  const rows = (...list: Array<[string, number]>) =>
    vi
      .mocked(prisma.creditTransaction.findMany)
      .mockResolvedValue(list.map(([type, amount]) => ({ type, amount })) as never)

  it('거둔 크레딧이 있고 되돌리지 않았으면 그 수를 답한다', async () => {
    rows(['REVOKE', -30])
    expect(await findOpenRefundClaim('user-1', 'pi_1')).toBe(30)
    expect(prisma.creditTransaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-1', sourceRef: 'pi_1' }),
      })
    )
  })

  it('되돌렸으면 없음', async () => {
    rows(['REVOKE', -30], ['GRANT', 30])
    expect(await findOpenRefundClaim('user-1', 'pi_1')).toBeNull()
  })

  it('되돌린 뒤 다시 거뒀으면 열려 있다', async () => {
    rows(['REVOKE', -30], ['GRANT', 30], ['REVOKE', -30])
    expect(await findOpenRefundClaim('user-1', 'pi_1')).toBe(30)
  })

  it('기록이 없으면(그냥 만료된 팩) 없음', async () => {
    rows()
    expect(await findOpenRefundClaim('user-1', 'pi_1')).toBeNull()
  })
})
