'use client'

// 클로드가 고칠 일 — AI는 번호만 고르고, 글은 workOrders.ts 에서 온다. 누가 읽어 갔는지를 있는 그대로 쓴다:
// 여드레 안에 읽은 세션이 없으면 그렇게 쓰고 복사 단추를 준다. 읽는 세션이 있으면 새 일도 스스로 가져가니 단추가 없다.

import type { MonthRow, PlannedMonthOrder, PlannedOrder, SalesState } from '@/lib/sales/types'
import {
  MONTH_ORDERS,
  orderSince,
  ordersPickedUp,
  orderText,
  WORK_ORDERS,
} from '@/lib/sales/workOrders'
import { CopyButton, Fold, Inner } from './parts'
import { dayText, FROM_CODE } from './words'

type Order = PlannedOrder | PlannedMonthOrder
const ALL_ORDERS = { ...WORK_ORDERS, ...MONTH_ORDERS }
const isWork = (order: Order) => order.id !== 'none' && order.id !== 'month_none'

/** 누가 읽어 갔나. 같은 일이 또 정해졌으면 처음 정한 날부터 본다. `taken`: 이 일을 읽었다. */
type Picked = { day: string; taken: boolean } | null
function pickedUp(state: SalesState, since: string, now: string): Picked {
  const read = ordersPickedUp(state, new Date(now))
  return read === null ? null : { day: dayText(read), taken: Date.parse(read) >= Date.parse(since) }
}
const pickedText = (picked: Picked): string =>
  picked === null
    ? '아직 아무도 안 가져갔어요. 지금 시키려면 복사해서 클로드에게 주세요.'
    : picked.taken
      ? `${picked.day}에 클로드가 읽어 갔어요.`
      : `클로드가 ${picked.day}에 마지막으로 봤어요. 다음에 볼 때 가져가요.`

export function Orders({
  state,
  months,
  now,
}: {
  state: SalesState
  months: MonthRow[] | 'unread'
  now: string
}) {
  const plan = state.plan
  const month = months === 'unread' ? undefined : months[0]
  const given: { when: string; order: Order; picked: Picked; same?: boolean }[] = []
  if (plan?.order) {
    const since = orderSince([{ at: plan.at, id: plan.order.id }, ...state.orders])
    given.push({
      when: '이번 주',
      order: plan.order,
      picked: pickedUp(state, since ?? plan.at, now),
    })
  }
  if (month?.order && months !== 'unread') {
    const since = orderSince(months.map(({ at, order }) => ({ at, id: order?.id ?? '' })))
    given.push({
      when: '이번 달',
      order: month.order,
      picked: pickedUp(state, since ?? month.at, now),
      same: month.order.id === 'month_offer' && !!month.proposal,
    })
  }
  const work = given.filter(({ order }) => isWork(order))
  const nobody = work.some(({ picked }) => picked === null)
  const hint =
    work.length === 0
      ? given.length === 0
        ? '첫 분석 뒤에 정해요.'
        : '지금은 없어요.'
      : `${ALL_ORDERS[work[0].order.id].title}${nobody ? ' · 아직 아무도 안 가져갔어요' : ''}`
  return (
    <Fold title="클로드가 고칠 일" hint={hint}>
      <p className="text-sm text-stone-600">
        AI가 혼자 못 하는 큰일이에요.{' '}
        {ordersPickedUp(state, new Date(now))
          ? '클로드가 만들고, 올리기 전에 물어봐요.'
          : '클로드에게 시키면 만들고, 올리기 전에 물어봐요.'}
      </p>
      {given.length === 0 && (
        <p className="mt-3 text-sm text-stone-700">아직 정한 일이 없어요. 첫 분석 뒤에 나와요.</p>
      )}
      {given.map((one) => (
        <OneOrder key={one.when} {...one} />
      ))}
      {plan?.fromCode.includes('order') && (
        <p className="mt-2 text-xs text-stone-500">{FROM_CODE.order}</p>
      )}
    </Fold>
  )
}

function OneOrder({
  when,
  order,
  picked,
  same = false,
}: {
  when: string
  order: Order
  picked: Picked
  /** 첫 화면의 "정해 주실 것"과 같은 일이다. */
  same?: boolean
}) {
  const { title, why, what, askFirst } = ALL_ORDERS[order.id]
  const text = orderText(order)
  return (
    <div className="mt-3 rounded-xl bg-stone-50 p-3">
      <p className="text-[13px] text-stone-500">{when}</p>
      <h3 className="text-[15px] font-semibold text-stone-900">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-stone-800">
        {why} {order.counts}
      </p>
      {isWork(order) && (
        <>
          <p className="mt-1 text-sm leading-relaxed text-stone-800">
            {what}
            {same
              ? ' 맨 위 ‘정해 주실 것’과 같은 일이에요.'
              : askFirst && ' 고치기 전에 먼저 물어봐요.'}
          </p>
          <p className={`mt-2 text-sm ${picked ? 'text-emerald-800' : 'text-amber-800'}`}>
            {pickedText(picked)}
          </p>
          <Inner title="일 전체 보기" className="mt-2">
            <p className="pb-2 text-[13px] text-stone-500">아래는 클로드가 읽는 글이에요.</p>
            <p className="select-text whitespace-pre-wrap break-words pb-2 text-[13px] leading-relaxed">
              {text}
            </p>
          </Inner>
          {!picked && <CopyButton text={text} label={`${when} 일 복사하기`} />}
        </>
      )}
    </div>
  )
}
