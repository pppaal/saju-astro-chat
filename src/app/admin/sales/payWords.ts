// "결제와 답" 칸의 말. 결제 회사와 우리 기록을 읽기만 한 숫자다 (payWindows.ts, answers.ts). 지난 28일.

import type { Count, SalesReport } from '@/lib/sales/types'
import { countText } from './words'

type Part = Pick<SalesReport, 'pay' | 'answers'>

export function setupText({ setup }: SalesReport['pay']): string {
  return {
    ok: '가격, 돈 단위, 애플페이와 구글페이가 모두 맞아요.',
    fault: '맞지 않는 데가 있어요. 맨 위를 봐 주세요.',
    unread: '못 읽었어요.',
  }[setup.state]
}

export function payRows({ pay, answers }: Part): [string, string][] {
  const times = (count: Count) => countText(count, '번')
  return [
    ['유료 버튼을 누른 사람', countText(pay.pressed, '명')],
    ['결제 창이 열린 횟수', times(pay.windows.opened)],
    ['돈을 낸 횟수', times(pay.windows.paid)],
    ['안 내고 닫힌 횟수', times(pay.windows.expired)],
    ['카드가 거절된 횟수', times(pay.windows.refused)],
    ['돈은 냈는데 크레딧을 못 받은 사람', countText(pay.paidWithoutCredits, '명')],
    ['답이 안 나와서 크레딧을 돌려준 일', countText(answers.failed, '건')],
    ['크레딧을 냈는데 답을 못 받은 일', countText(answers.missing, '건')],
  ]
}

export function payHint({ pay, answers }: Part): string {
  const { opened, paid } = pay.windows
  if (typeof opened === 'number' && typeof paid === 'number') {
    return `28일 동안 결제 창이 ${countText(opened, '번')} 열렸고, 돈은 ${countText(paid, '번')} 냈어요.`
  }
  const nothing = [pay.pressed, pay.paidWithoutCredits, answers.failed, answers.missing]
  return pay.setup.state === 'unread' && nothing.every((count) => count === 'unread')
    ? '못 읽었어요.'
    : '결제 창 수는 못 읽었어요. 나머지는 안에 있어요.'
}
