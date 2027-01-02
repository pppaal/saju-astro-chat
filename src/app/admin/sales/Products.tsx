'use client'

// 상품 다섯 개 — 지난 28일 표, 막힌 것 같은 곳, 모든 숫자.

import { useState } from 'react'
import { PRODUCT_NAME, SITE_NAME, STEP_NAME } from '@/lib/sales/names'
import {
  SALES_PRODUCTS,
  SALES_STEPS,
  SITE_STEPS,
  type Count,
  type SalesReport,
  type WindowKey,
} from '@/lib/sales/types'
import { DeadButtons, Fold, Inner, NUMBER } from './parts'
import * as words from './words'

export function Products({ report }: { report: SalesReport }) {
  const dead = words.deadButtonsText(report.windows, 'table')
  const forAll = words.sameForAll(report)
  return (
    <Fold title="상품 다섯 개" hint={words.productsHint(report)}>
      {report.site.last28.visitors === 0 ? (
        <p className="text-sm text-stone-700">
          지난 28일에 온 사람이 없어서 보여 줄 숫자가 없어요.
        </p>
      ) : (
        <>
          <p className="mb-2 text-[13px] text-stone-500">지난 28일이에요.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-stone-500">
                  <th scope="col" className="pb-2 text-left font-medium">
                    상품
                  </th>
                  {words.COLUMNS.map(({ step, head }) => (
                    <th key={step} scope="col" className="w-[15%] pb-2 text-right font-medium">
                      {head[0]} <br />
                      {head[1]}
                    </th>
                  ))}
                </tr>
              </thead>
              {SALES_PRODUCTS.map((product) => (
                <ProductRows key={product} product={product} report={report} quiet={!!forAll} />
              ))}
            </table>
          </div>
          {forAll && (
            <p className="border-t border-stone-200 py-3 text-sm text-stone-900">{forAll}</p>
          )}
          <p className="border-t border-stone-200 pt-3 text-xs leading-relaxed text-stone-500">
            {words.tableNotes(report).join(' ')}
          </p>
          {dead && <DeadButtons text={dead} />}
          <AllNumbers report={report} />
          <Inner title="어떻게 셌나요?">
            <ul className="list-disc space-y-1 pb-2 pl-5 text-[13px]">
              {words.HOW_WE_COUNT.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </Inner>
        </>
      )}
    </Fold>
  )
}

function ProductRows({
  product,
  report,
  quiet,
}: {
  product: (typeof SALES_PRODUCTS)[number]
  report: SalesReport
  /** 막힌 곳을 한 줄로 따로 말했으니 여기서는 숫자만. */
  quiet: boolean
}) {
  const counts = report.products[product].last28
  const leak = report.leaks[product]
  const { place, text } = words.leakWords(leak, product, counts)
  return (
    <tbody className="border-t border-stone-200">
      <tr className="text-stone-900">
        <th scope="row" className="whitespace-nowrap py-1.5 text-left align-baseline font-semibold">
          {PRODUCT_NAME[product]}
        </th>
        {words.COLUMNS.map(({ step, leak: pair }) => {
          const here = leak.kind === 'leak' && pair === leak.at
          const count = counts[step]
          return (
            <td key={step} className={NUMBER}>
              <span
                className={
                  here
                    ? 'rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-800'
                    : typeof count === 'number'
                      ? ''
                      : 'text-xs text-stone-500'
                }
              >
                {words.cellText(count)}
              </span>
            </td>
          )
        })}
      </tr>
      {!quiet && (
        <tr>
          <td colSpan={words.COLUMNS.length + 1} className="pb-2.5 text-[13px] text-stone-600">
            {place && <strong className="block font-semibold text-rose-800">{place}</strong>}
            {text}
          </td>
        </tr>
      )}
    </tbody>
  )
}

const ALL_WINDOWS: { key: WindowKey; head: string }[] = [
  { key: 'yesterday', head: '어제' },
  { key: 'last7', head: '7일' },
  { key: 'prev7', head: '그 전 7일' },
  { key: 'last28', head: '28일' },
]

function AllNumbers({ report }: { report: SalesReport }) {
  const [shown, setShown] = useState<'site' | (typeof SALES_PRODUCTS)[number]>('site')
  const rows: { key: string; name: string; counts: Count[]; money?: boolean }[] =
    shown === 'site'
      ? SITE_STEPS.map((step) => ({
          key: step,
          name: SITE_NAME[step],
          counts: ALL_WINDOWS.map(({ key }) => report.site[key][step]),
          money: step === 'cents',
        }))
      : SALES_STEPS.map((step) => ({
          key: step,
          name: STEP_NAME[step],
          counts: ALL_WINDOWS.map(({ key }) => report.products[shown][key][step]),
        }))
  return (
    <Inner title="모든 숫자 보기" className="mt-3">
      <div className="flex flex-wrap gap-1.5 pb-3">
        {(['site', ...SALES_PRODUCTS] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={shown === key}
            onClick={() => setShown(key)}
            className={`min-h-11 rounded-full px-3 text-[13px] font-medium ${
              shown === key ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            {key === 'site' ? '사이트 전체' : PRODUCT_NAME[key]}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-xs text-stone-500">
              <th scope="col" className="pb-1 text-left font-medium">
                무엇
              </th>
              {ALL_WINDOWS.map(({ key, head }) => (
                <th key={key} scope="col" className="pb-1 pl-1 text-right font-medium">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t border-stone-100">
                <th scope="row" className="py-1.5 pr-1 text-left font-normal">
                  {row.name}
                </th>
                {row.counts.map((count, i) => (
                  <td key={ALL_WINDOWS[i].key} className={`${NUMBER} whitespace-nowrap`}>
                    {row.money ? words.moneyText(count) : words.cellText(count)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Inner>
  )
}
