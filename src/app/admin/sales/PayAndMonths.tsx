'use client'

// 결제와 답, 그리고 달마다 본 숫자.

import type { MonthRow, SalesReport } from '@/lib/sales/types'
import * as month from './monthWords'
import { Fold, NUMBER } from './parts'
import { payHint, payRows, setupText } from './payWords'

export function Pay({ report }: { report: SalesReport }) {
  return (
    <Fold title="결제와 답" hint={payHint(report)}>
      <p className="text-sm text-stone-800">결제 설정: {setupText(report.pay)}</p>
      <dl className="mt-3 divide-y divide-stone-100 border-t border-stone-100 text-sm">
        {payRows(report).map(([name, value]) => (
          <div key={name} className="flex justify-between gap-3 py-2">
            <dt className="text-stone-600">{name}</dt>
            <dd className="shrink-0 font-medium text-stone-900">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-stone-500">지난 28일이에요. 읽기만 하고 고치지 않아요.</p>
    </Fold>
  )
}

export function Months({ months, now }: { months: MonthRow[] | 'unread'; now: string }) {
  const shown = months === 'unread' ? [] : months.slice(0, month.MONTHS_SHOWN)
  return (
    <Fold title="달마다" hint={month.monthsHint(months, now)}>
      {shown.length === 0 ? (
        <p className="text-sm text-stone-700">
          {months === 'unread'
            ? '지난달 기록을 못 읽었어요. 잠시 뒤 새로고침을 눌러 보세요.'
            : `매달 첫 월요일에 지난달 전체를 봐요. ${month.monthsHint(months, now)}`}
        </p>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-stone-500">
                <th scope="col" className="pb-2 text-left font-medium">
                  달
                </th>
                {month.MONTH_COLUMNS.map((name) => (
                  <th key={name} scope="col" className="pb-2 pl-1 text-right font-medium">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.month} className="border-t border-stone-100 text-stone-900">
                  <th scope="row" className="whitespace-nowrap py-1.5 text-left font-medium">
                    {month.monthName(row.month, now)}
                  </th>
                  {month.monthCells(row).map((cell, i) => (
                    <td key={month.MONTH_COLUMNS[i]} className={NUMBER}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-stone-200 pt-2 text-xs leading-relaxed text-stone-500">
            {month.monthNotes(shown, now).join(' ')}
          </p>
          <Review row={shown[0]} now={now} />
        </>
      )}
    </Fold>
  )
}

/** 마지막 달을 보고 적은 말. */
function Review({ row, now }: { row: MonthRow; now: string }) {
  return (
    <div className="mt-4 border-t border-stone-200 pt-3">
      <h3 className="text-sm font-semibold text-stone-900">
        {month.monthName(row.month, now)}을 보고
      </h3>
      <dl className="mt-2 space-y-3 text-sm leading-relaxed text-stone-800">
        {(
          [
            ['정해 주실 것', row.proposal],
            ['이 방향인 까닭', row.why],
            ['도움이 된 것', row.helped],
            ['도움이 안 된 것', row.failed],
            ['아직 모르는 것', row.unclear],
          ] as const
        )
          .filter(([, text]) => text)
          .map(([name, text]) => (
            <div key={name}>
              <dt className="text-[13px] font-semibold text-stone-500">{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
      </dl>
      {row.fromCode && (
        <p className="mt-2 text-xs text-stone-500">
          AI 글에 틀린 데가 있어서 뺐어요. 대신 숫자만 보고 쓴 짧은 글이에요.
        </p>
      )}
    </div>
  )
}
