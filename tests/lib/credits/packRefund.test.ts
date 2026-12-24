/**
 * packRefund — 팩 환불을 Stripe 에 보내고, 답이 애매하면 실제 환불을 찾아본다.
 *
 * 지키는 것:
 *  - 금액을 계산하지 않는다(amount 를 보내지 않으면 Stripe 가 결제 전액을 돌려준다).
 *  - 같은 팩은 같은 멱등키·같은 내용. 키를 바꾸는 건 그 키로는 더 실행될 수 없을 때뿐이다.
 *  - 'refused' 는 돈이 안 움직인 게 확실할 때만. 앞선 시도 하나라도 애매했으면, 뒤에 온 4xx 는
 *    증거가 아니다. 모르면 'unknown'.
 */

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Stripe from 'stripe'

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: { creditTransaction: { findMany: vi.fn(), update: vi.fn() } },
}))

import { closeRefundClaim, readRefundClaims, sendPackRefund } from '@/lib/credits/packRefund'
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
const IN_USE = { statusCode: 409, code: 'idempotency_key_in_use' } as const
const keyInUse = () =>
  new Stripe.errors.StripeInvalidRequestError(raw({ type: 'invalid_request_error', ...IN_USE }))
const keyInUseByItsOwnType = () =>
  new Stripe.errors.StripeIdempotencyError(raw({ type: 'idempotency_error', ...IN_USE }))
const tooMany = () =>
  new Stripe.errors.StripeRateLimitError(raw({ type: 'invalid_request_error', statusCode: 429 }))
const noPermission = () =>
  new Stripe.errors.StripePermissionError(raw({ type: 'invalid_request_error', statusCode: 403 }))
const badKey = () =>
  new Stripe.errors.StripeAuthenticationError(
    raw({ type: 'invalid_request_error', statusCode: 401 })
  )
const otherParameters = () =>
  new Stripe.errors.StripeIdempotencyError(raw({ type: 'idempotency_error', statusCode: 400 }))

const create = vi.fn()
const list = vi.fn()
const stripe = { refunds: { create, list } } as unknown as Stripe
const CLAIMED_AT = new Date('2026-12-24T09:00:00.000Z')
const send = (options: { resuming?: boolean } = {}) =>
  sendPackRefund(stripe, PACK, { claimedAt: CLAIMED_AT, ...options })
const USUAL_KEY = 'refund_pack_pack-1'
const NEXT_KEY = `refund_pack_pack-1_${CLAIMED_AT.getTime()}`
const keys = () => create.mock.calls.map(([, options]) => options.idempotencyKey)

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
    expect(options).toMatchObject({ idempotencyKey: USUAL_KEY })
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

describe('sendPackRefund — 처음 받은 답이 거절', () => {
  // 끊긴 연결은 라이브러리가 스스로 다시 보내므로, 처음 받은 답이 처음 보낸 요청의 답이 아닐 수
  // 있다. 거절은 환불 목록을 봐야 거절이다.
  it.each([
    ['분쟁 중인 결제', badRequest('charge_disputed')],
    ['환불할 수 없는 결제', badRequest('charge_not_refundable')],
    ['이유를 말하지 않는 잘못된 요청', badRequest()],
    ['키 권한', badKey()],
    ['권한 없음', noPermission()],
    ['너무 잦은 요청', tooMany()],
  ])('%s → 한 번 찾아본다: 없으면 refused, 못 찾아보면 unknown', async (_name, error) => {
    create.mockRejectedValue(error)
    expect(await send()).toEqual({ status: 'refused' })
    expect(create).toHaveBeenCalledTimes(1)
    expect(list).toHaveBeenCalledTimes(1)

    list.mockResolvedValue({ data: [refund()] })
    expect(await send()).toMatchObject({ status: 'refunded', refundId: 're_1' })

    list.mockRejectedValue(error)
    expect(await send()).toEqual({ status: 'unknown' })
  })

  it('한 번의 시도는 요청 하나다', async () => {
    create.mockResolvedValue(refund())
    await send()
    expect(create.mock.calls[0][1]).toMatchObject({ maxNetworkRetries: 0 })
  })

  // 진짜 라이브러리로: maxNetworkRetries 가 0 이어도 끊긴 요청은 한 번 더 간다.
  it.each([
    [429, 429],
    [403, 500],
    [400, 500],
  ])('끊긴 요청이 환불을 냈고 다시 보낸 답이 %i, 찾아본 답이 %i → unknown', async (again, look) => {
    const asked: string[] = []
    const server = createServer((req, res) => {
      asked.push(req.method ?? '')
      req.resume()
      if (asked.length === 1) return void req.socket.destroy()
      res.writeHead(req.method === 'GET' ? look : again, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: { type: 'invalid_request_error', message: 'x' } }))
    })
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
    try {
      const { port } = server.address() as AddressInfo
      const real = new Stripe('sk_test_x', { host: '127.0.0.1', port, protocol: 'http' })
      expect(await sendPackRefund(real, PACK, { claimedAt: CLAIMED_AT })).toEqual({
        status: 'unknown',
      })
      expect(asked.slice(0, 3)).toEqual(['POST', 'POST', 'GET'])
    } finally {
      server.close()
    }
  })

  it('이미 환불된 결제면 그 환불을 찾아 환불로 답한다', async () => {
    create.mockRejectedValue(badRequest('charge_already_refunded'))
    list.mockResolvedValue({ data: [refund({ id: 're_dashboard', metadata: {} })] })
    expect(await send()).toMatchObject({ status: 'refunded', refundId: 're_dashboard' })
    expect(create).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['찾아볼 수 없으면', () => list.mockRejectedValue(connectionLost())],
    ['목록에 없으면', () => list.mockResolvedValue({ data: [] })],
  ])('이미 환불됐다는데 %s 모른다고 한다', async (_name, prepare) => {
    create.mockRejectedValue(badRequest('charge_already_refunded'))
    prepare()
    expect(await send()).toEqual({ status: 'unknown' })
    expect(create).toHaveBeenCalledTimes(1)
  })
})

describe('sendPackRefund — 답이 애매할 때', () => {
  const UNCLEAR: Array<[string, Error]> = [
    ['연결 끊김', connectionLost()],
    ['Stripe 쪽 오류', serverError()],
    ['같은 키를 처리 중', keyInUse()],
    ['같은 키를 처리 중(멱등 오류로 표시)', keyInUseByItsOwnType()],
    [
      '다른 요청이 결제를 잡고 있음',
      new Stripe.errors.StripeRateLimitError(raw({ statusCode: 429, code: 'lock_timeout' })),
    ],
    ['알 수 없는 오류', new Error('boom')],
  ]

  it.each(UNCLEAR)('%s: 이미 나간 환불을 찾으면 환불로 답한다', async (_name, error) => {
    create.mockRejectedValue(error)
    list.mockResolvedValue({ data: [refund()] })
    expect(await send()).toMatchObject({ status: 'refunded', refundId: 're_1' })
    expect(create).toHaveBeenCalledTimes(1)
    expect(list.mock.calls[0][0]).toMatchObject({ payment_intent: 'pi_1' })
  })

  // 돈이 이미 나갔을 수 있다. 뒤따른 요청이 퇴짜를 맞은 건 그 돈에 대해 아무 말도 하지 않는다.
  describe.each(UNCLEAR)('%s, 그 뒤에', (_name, first) => {
    it.each([
      ['너무 잦은 요청', tooMany()],
      ['권한 없음', noPermission()],
      ['키 권한', badKey()],
    ])('찾아보기가 거절되면(%s) unknown', async (_n, error) => {
      create.mockRejectedValue(first)
      list.mockRejectedValue(error)
      expect(await send()).toEqual({ status: 'unknown' })
      expect(create).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['너무 잦은 요청', tooMany()],
      ['권한 없음', noPermission()],
      ['키 권한', badKey()],
      ['이유를 말하지 않는 잘못된 요청', badRequest()],
    ])('두 번째 시도가 거절되면(%s) unknown', async (_n, error) => {
      create.mockRejectedValueOnce(first).mockRejectedValueOnce(error)
      expect(await send()).toEqual({ status: 'unknown' })
    })

    it('두 번째에 환불할 수 없는 결제라고 하고 나간 환불도 없으면 refused', async () => {
      const never = badRequest('charge_not_refundable')
      create.mockRejectedValueOnce(first).mockRejectedValueOnce(never)
      expect(await send()).toEqual({ status: 'refused' })

      create.mockRejectedValueOnce(first).mockRejectedValueOnce(never)
      list.mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(tooMany())
      expect(await send()).toEqual({ status: 'unknown' })
    })

    // 분쟁 중인 결제의 돈은 은행이 정한다. 묶인 크레딧은 사람이 보고 정한다.
    it('두 번째에 분쟁 중이라고 하면 unknown', async () => {
      create.mockRejectedValueOnce(first).mockRejectedValueOnce(badRequest('charge_disputed'))
      expect(await send()).toEqual({ status: 'unknown' })
    })
  })

  it('아직 없으면 한 번 더 보낸다 — 끝났는지 모르면 같은 키, 같은 내용으로', async () => {
    create.mockRejectedValueOnce(connectionLost()).mockResolvedValueOnce(refund())
    expect(await send()).toMatchObject({ status: 'refunded' })
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0])
  })

  // Stripe 는 한 키에 한 번 준 답을 되풀이한다. 500 으로 끝난 키로는 환불이 영영 안 된다.
  it('Stripe 쪽 오류로 끝난 키는 다시 쓰지 않는다 — 이 환불만의 다음 키로 보낸다', async () => {
    const answers = new Map<string, Error>()
    create.mockImplementation(async (_params, { idempotencyKey }) => {
      if (!answers.size) answers.set(idempotencyKey, serverError())
      const kept = answers.get(idempotencyKey)
      if (kept) throw kept
      return refund({ id: 're_next' })
    })
    expect(await send()).toMatchObject({ status: 'refunded', refundId: 're_next' })
    expect(keys()).toEqual([USUAL_KEY, NEXT_KEY])
    expect(create.mock.calls[1][0]).toEqual(create.mock.calls[0][0])
  })

  it('두 번 다 애매하면 unknown — 아직 처리 중일 수 있다. 사람에게 알린다', async () => {
    create.mockRejectedValue(connectionLost())
    expect(await send()).toEqual({ status: 'unknown' })
    expect(create).toHaveBeenCalledTimes(2)
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('다른 사람이 한 부분 환불이나 실패한 환불을 우리 환불로 세지 않는다', async () => {
    create.mockRejectedValueOnce(connectionLost()).mockResolvedValueOnce(refund({ id: 're_new' }))
    list.mockResolvedValue({
      data: [refund({ id: 're_part', metadata: {} }), refund({ id: 're_bad', status: 'failed' })],
    })
    expect(await send()).toMatchObject({ refundId: 're_new' })
  })

  it('같은 키가 예전에 다른 내용으로 쓰였으면: 그 환불을 찾고, 없으면 다음 키로 보낸다', async () => {
    create.mockRejectedValueOnce(otherParameters())
    list.mockResolvedValueOnce({ data: [refund({ amount: 940 })] })
    expect(await send()).toMatchObject({
      status: 'refunded',
      refunded: { amount: 940, currency: 'usd' },
    })

    create.mockReset()
    create.mockRejectedValueOnce(otherParameters()).mockResolvedValueOnce(refund())
    expect(await send()).toMatchObject({ status: 'refunded', refunded: { amount: 999 } })
    expect(keys()).toEqual([USUAL_KEY, NEXT_KEY])
  })
})

describe('sendPackRefund — 끝나지 않은 환불을 이어서', () => {
  it('먼저 찾아보고, 있으면 새로 보내지 않는다', async () => {
    list.mockResolvedValue({ data: [refund()] })
    expect(await send({ resuming: true })).toMatchObject({ status: 'refunded', refundId: 're_1' })
    expect(create).not.toHaveBeenCalled()
  })

  it('없으면 같은 키로 보낸다', async () => {
    create.mockResolvedValue(refund())
    expect(await send({ resuming: true })).toMatchObject({ status: 'refunded' })
    expect(keys()).toEqual([USUAL_KEY])
  })

  it('다른 데서 한 부분 환불은 끝난 환불이 아니다 — 나머지를 보낸다', async () => {
    list.mockResolvedValue({ data: [refund({ id: 're_part', metadata: {} })] })
    create.mockResolvedValue(refund({ id: 're_rest' }))
    expect(await send({ resuming: true })).toMatchObject({ refundId: 're_rest' })
  })

  it('환불할 수 없는 결제라고 하고 나간 환불도 없으면 refused — 크레딧이 돌아갈 수 있다', async () => {
    create.mockRejectedValue(badRequest('charge_not_refundable'))
    expect(await send({ resuming: true })).toEqual({ status: 'refused' })
    expect(list).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['너무 잦은 요청', tooMany()],
    ['권한 없음', noPermission()],
    ['키 권한', badKey()],
    ['분쟁 중', badRequest('charge_disputed')],
    ['이유를 말하지 않는 잘못된 요청', badRequest()],
  ])('첫 답이 거절이어도(%s) unknown — 앞선 시도가 있었다', async (_name, error) => {
    create.mockRejectedValue(error)
    expect(await send({ resuming: true })).toEqual({ status: 'unknown' })
  })

  it('찾아볼 수 없으면 보내지 않고 unknown', async () => {
    list.mockRejectedValue(connectionLost())
    expect(await send({ resuming: true })).toEqual({ status: 'unknown' })
    expect(create).not.toHaveBeenCalled()
  })
})

describe('readRefundClaims', () => {
  type Row = [type: string, amount: number, stripeRefund?: string, ref?: string]
  const rows = (...list: Row[]) =>
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue(
      list.map(([type, amount, stripeRefund, sourceRef = 'pi_1'], i) => ({
        id: `tx-${i}`,
        type,
        amount,
        sourceRef,
        metadata: { purchaseId: 'pack-1', ...(stripeRefund ? { stripeRefund } : {}) },
      })) as never
    )
  const read = async () => (await readRefundClaims('user-1', ['pi_1'])).get('pi_1')

  it('거둔 크레딧이 있고 끝났다는 표시가 없으면 열려 있다', async () => {
    rows(['REVOKE', -30, 'open'])
    expect(await read()).toMatchObject({ state: 'open', credits: 30 })
    expect(prisma.creditTransaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-1', sourceRef: { in: ['pi_1'] } }),
        orderBy: { createdAt: 'asc' },
      })
    )
  })

  it('되돌렸으면 없음', async () => {
    rows(['REVOKE', -30, 'open'], ['GRANT', 30])
    expect(await read()).toBeUndefined()
  })

  it('되돌린 뒤 다시 거뒀으면 마지막 것이 말한다', async () => {
    rows(['REVOKE', -30, 'open'], ['GRANT', 30], ['REVOKE', -30, 're_2'])
    expect(await read()).toMatchObject({ state: 'done', credits: 30 })
    rows(['REVOKE', -30], ['GRANT', 30], ['REVOKE', -30, 'open'])
    expect(await read()).toMatchObject({ state: 'open', credits: 30 })
  })

  it('표시가 없는 기록(옛 버전, Stripe 대시보드)은 끝난 환불이다', async () => {
    rows(['REVOKE', -30])
    expect(await read()).toMatchObject({ state: 'done' })
  })

  it('기록이 없으면(그냥 만료된 팩) 없음, 물어볼 결제가 없으면 묻지 않는다', async () => {
    rows()
    expect(await read()).toBeUndefined()
    vi.mocked(prisma.creditTransaction.findMany).mockClear()
    expect((await readRefundClaims('user-1', [])).size).toBe(0)
    expect(prisma.creditTransaction.findMany).not.toHaveBeenCalled()
  })

  it('끝나면 그 기록에 환불 번호를 남긴다 — 다른 내용은 그대로', async () => {
    rows(['REVOKE', -30, 'open'], ['GRANT', 30], ['REVOKE', -30, 'open'])
    await closeRefundClaim('user-1', 'pi_1', 're_9')
    expect(prisma.creditTransaction.update).toHaveBeenCalledWith({
      where: { id: 'tx-2' },
      data: { metadata: { purchaseId: 'pack-1', stripeRefund: 're_9' } },
    })
  })

  it('표시를 못 남겨도 환불은 끝난 것이다 — 던지지 않는다', async () => {
    vi.mocked(prisma.creditTransaction.findMany).mockRejectedValue(new Error('db'))
    await expect(closeRefundClaim('user-1', 'pi_1', 're_9')).resolves.toBeUndefined()
  })
})
