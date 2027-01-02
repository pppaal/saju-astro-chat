'use client'

// 클로드가 고칠 일 — AI는 번호만 고르고, 글은 workOrders.ts 에서 온다. 누가 읽어 갔는지를 있는 그대로 쓴다:
// 가져갈 세션은 아직 없어서, 아무도 안 읽었으면 그렇게 쓰고 복사 단추를 준다.

import type { MonthRow, PlannedMonthOrder, PlannedOrder, SalesState } from '@/lib/sales/types'
import { MONTH_ORDERS, ordersPickedUp, orderText, WORK_ORDERS } from '@/lib/sales/workOrders'
import { CopyButton, Fold, Inner } from './parts'
import { dayText, FROM_CODE } from './words'

type Order = PlannedOrder | PlannedMonthOrder
const ALL_ORDERS = { ...WORK_ORDERS, ...MONTH_ORDERS }
const isWork = (order: Order) => order.id !== 'none' && order.id !== 'month_none'

/** 이 일이 정해진 뒤에 누가 읽었나. 오래된 읽음은 읽음으로 치지 않는다. */
function readAfter(state: SalesState, givenAt: string, now: string): string | null {
  const read = ordersPickedUp(state, new Date(now))
  return read !== null && Date.parse(read) >= Date.parse(givenAt) ? read : null
}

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
  const given = [
    ...(plan?.order ? [{ when: '이번 주', at: plan.at, order: plan.order as Order }] : []),
    ...(month?.order ? [{ when: '이번 달', at: month.at, order: month.order as Order }] : []),
  ]
  const work = given.filter(({ order }) => isWork(order))
  const waiting = work.filter(({ at }) => readAfter(state, at, now) === null)
  const hint =
    work.length === 0
      ? given.length === 0
        ? '첫 분석 뒤에 정해요.'
        : '지금은 없어요.'
      : `${ALL_ORDERS[work[0].order.id].title}${waiting.length > 0 ? ' · 아직 아무도 안 가져갔어요' : ''}`
  return (
    <Fold title="클로드가 고칠 일" hint={hint}>
      <p className="text-sm text-stone-600">
        AI가 혼자 못 하는 큰일이에요. 클로드가 만들고, 올리기 전에 물어봐요.
      </p>
      {given.length === 0 && (
        <p className="mt-3 text-sm text-stone-700">아직 정한 일이 없어요. 첫 분석 뒤에 나와요.</p>
      )}
      {given.map(({ when, at, order }) => (
        <OneOrder key={when} when={when} order={order} read={readAfter(state, at, now)} />
      ))}
      {plan?.fromCode.includes('order') && (
        <p className="mt-2 text-xs text-stone-500">{FROM_CODE.order}</p>
      )}
    </Fold>
  )
}

function OneOrder({ when, order, read }: { when: string; order: Order; read: string | null }) {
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
            {askFirst && ' 고치기 전에 먼저 물어봐요.'}
          </p>
          <p className={`mt-2 text-sm ${read ? 'text-emerald-800' : 'text-amber-800'}`}>
            {read
              ? `${dayText(read)}에 클로드가 읽어 갔어요.`
              : '아직 아무도 안 가져갔어요. 지금 시키려면 복사해서 클로드에게 주세요.'}
          </p>
          <Inner title="일 전체 보기" className="mt-2">
            <p className="select-text whitespace-pre-wrap break-words pb-2 text-[13px] leading-relaxed">
              {text}
            </p>
          </Inner>
          {!read && <CopyButton text={text} label={`${when} 일 복사하기`} />}
        </>
      )}
    </div>
  )
}
