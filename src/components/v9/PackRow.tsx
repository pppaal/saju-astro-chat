'use client'

/**
 * 팩 한 줄(PackRow) — 크레딧 팩 하나의 장부 줄(브리프 §3.5, 시안 Pricing9 · TopUp9).
 *
 *   [ 70      ]  PLUS  [RECOMMENDED]           [ Buy ]
 *   [ CREDITS ]  $19.99  ≈ $0.29 / question
 *                ≈ 70 questions · or 35 five-card spreads
 *
 * 두 모양:
 *   - mode 'buy'(기본, /pricing 장부): <li><article> + h3(크레딧 수) + 40px 'Buy' 알약(누름 높이
 *     44px). Recommended 줄은 먹 채운 알약. data-testid="buy-pack-{id}"(e2e 09) — 첫 구매 한정
 *     팩(starter)은 그리드 밖이라(buy-pack-starter 0개) 이 표지를 달지 않는다. <PackList> 안에 둔다.
 *   - mode 'select'(충전 시트): 네이티브 라디오가 든 <label> 카드. 고르면 --surface + 1.5px 먹 테.
 *     첫 구매 한정 팩은 이름 자리에 'First purchase · once'. fieldset/legend 는 호출자가 그린다.
 *
 * **숫자는 모두 호출자가 넘긴다** — lib/payments/packMath 의 packDisplay(id, currency, locale)
 * 결과(pricing.ts · creditCosts.ts 에서만 나온 값)를 그대로 pack 에 넣는다. 이 부품은 숫자를
 * 계산하거나 적지 않는다. 'Recommended' 는 결정 23(‘Best value’ 금지), 보너스 문구 없음.
 *
 * 클라이언트 부품 — 'buy' 의 onBuy · 'select' 의 onSelect 를 클라이언트 부모가 넘긴다(useId 사용).
 */

import Link from 'next/link'
import { useId, type ReactNode } from 'react'
import type { PackDisplay } from '@/lib/payments/packMath'
import { PACK, PACK_NAME } from './moneyCopy'
import { fill, pick, type Lang } from './v9Copy'
import s from './PackRow.module.css'

/** PackRow 가 그리는 값 — packDisplay() 결과를 그대로 넘기면 된다. */
export type PackRowData = Pick<
  PackDisplay,
  | 'id'
  | 'credits'
  | 'price'
  | 'perQuestionPrice'
  | 'questions'
  | 'largeSpreads'
  | 'recommended'
  | 'firstPurchaseOnly'
>

interface PackRowBase {
  pack: PackRowData
  locale: Lang
  /** 세금 별도(taxBehavior exclusive)면 가격 옆에 '+ tax where applicable'. */
  taxExclusive?: boolean
  className?: string
}

export interface PackRowBuyProps extends PackRowBase {
  mode?: 'buy'
  /** 'Buy' 를 누르면(동의 · 결제 흐름은 호출자 몫). */
  onBuy?: (id: PackRowData['id']) => void
  /** 버튼 대신 링크(게스트 → 로그인 등). */
  buyHref?: string
  /** 막힘(세션 확인 중 등) — 이유 줄의 id 를 함께 넘긴다(조용히 막힌 버튼 금지). */
  disabled?: boolean
  disabledReasonId?: string
  /** 처리 중(결제창 여는 중). */
  busy?: boolean
}

export interface PackRowSelectProps extends PackRowBase {
  mode: 'select'
  /** 라디오 묶음 이름. */
  name: string
  checked: boolean
  onSelect: (id: PackRowData['id']) => void
  /** 결과 줄('8 questions — or 4 five-card spreads') — 기본: 첫 구매 한정 팩만. */
  showOutcome?: boolean
}

export type PackRowProps = PackRowBuyProps | PackRowSelectProps

function Count({ pack, locale, as }: { pack: PackRowData; locale: Lang; as: 'h3' | 'span' }) {
  const Tag = as
  return (
    <Tag className={s.count}>
      <span className={s.num}>{pack.credits}</span>
      <span className={s.unit}>{pick(PACK.credits, locale)}</span>
    </Tag>
  )
}

function NameLine({ pack, locale }: { pack: PackRowData; locale: Lang }) {
  return (
    <span className={s.name}>
      {pack.firstPurchaseOnly ? (
        <span>
          {pick(PACK.firstPurchase, locale)} · <b>{pick(PACK.once, locale)}</b>
        </span>
      ) : (
        <span>{pick(PACK_NAME[pack.id], locale)}</span>
      )}
      {pack.recommended ? (
        <span className={s.badge} data-v9-recommended="">
          {pick(PACK.recommended, locale)}
        </span>
      ) : null}
    </span>
  )
}

function PriceLine({
  pack,
  locale,
  taxExclusive,
}: {
  pack: PackRowData
  locale: Lang
  taxExclusive?: boolean
}) {
  return (
    <span className={s.priceLine}>
      <span className={s.price}>{pack.price}</span>
      {taxExclusive ? <span className={s.tax}>{pick(PACK.taxExclusive, locale)}</span> : null}
      <span className={s.perQ}>
        {fill(pick(PACK.perQuestion, locale), { price: pack.perQuestionPrice })}
      </span>
    </span>
  )
}

function outcomeText(pack: PackRowData, locale: Lang, exact: boolean): string {
  return fill(pick(exact ? PACK.outcomeExact : PACK.outcome, locale), {
    q: pack.questions,
    s: pack.largeSpreads,
  })
}

/** 장부 목록 — mode 'buy' 줄을 담는 <ul>(아래 실선 하나). */
export function PackList({
  children,
  className,
  ariaLabel,
}: {
  children: ReactNode
  className?: string
  ariaLabel?: string
}) {
  return (
    <ul className={[s.list, className].filter(Boolean).join(' ')} aria-label={ariaLabel}>
      {children}
    </ul>
  )
}

function BuyRow({
  pack,
  locale,
  taxExclusive,
  onBuy,
  buyHref,
  disabled = false,
  disabledReasonId,
  busy = false,
  className,
}: PackRowBuyProps) {
  const buyLabel = fill(pick(PACK.buyAria, locale), { credits: pack.credits, price: pack.price })
  const testId = pack.firstPurchaseOnly ? undefined : `buy-pack-${pack.id}`
  const btnCls = [s.buy, pack.recommended ? s.buyRec : '', disabled ? s.off : '']
    .filter(Boolean)
    .join(' ')
  const soft = disabled || busy

  const action =
    buyHref !== undefined && !soft ? (
      <Link href={buyHref} className={btnCls} aria-label={buyLabel} data-testid={testId}>
        {pick(PACK.buy, locale)}
      </Link>
    ) : (
      <button
        type="button"
        className={btnCls}
        aria-label={buyLabel}
        aria-disabled={soft ? true : undefined}
        aria-busy={busy ? true : undefined}
        aria-describedby={disabled ? disabledReasonId : undefined}
        data-testid={testId}
        onClick={soft ? undefined : () => onBuy?.(pack.id)}
      >
        {pick(PACK.buy, locale)}
      </button>
    )

  return (
    <li className={[s.item, className].filter(Boolean).join(' ')} data-pack={pack.id}>
      <article className={s.row}>
        <Count pack={pack} locale={locale} as="h3" />
        <span className={s.mid}>
          <NameLine pack={pack} locale={locale} />
          <PriceLine pack={pack} locale={locale} taxExclusive={taxExclusive} />
        </span>
        {action}
        <p className={s.outcome}>{outcomeText(pack, locale, false)}</p>
      </article>
    </li>
  )
}

function SelectRow({
  pack,
  locale,
  taxExclusive,
  name,
  checked,
  onSelect,
  showOutcome,
  className,
}: PackRowSelectProps) {
  const outcomeId = useId()
  const withOutcome = showOutcome ?? pack.firstPurchaseOnly
  const aria = pack.firstPurchaseOnly
    ? PACK.selectAriaFirst
    : pack.recommended
      ? PACK.selectAriaRecommended
      : PACK.selectAria
  return (
    <label
      className={[s.card, checked ? s.checked : '', className].filter(Boolean).join(' ')}
      data-pack={pack.id}
    >
      <Count pack={pack} locale={locale} as="span" />
      <span className={s.mid}>
        <NameLine pack={pack} locale={locale} />
        <PriceLine pack={pack} locale={locale} taxExclusive={taxExclusive} />
      </span>
      <input
        type="radio"
        className={s.radio}
        name={name}
        value={pack.id}
        checked={checked}
        onChange={() => onSelect(pack.id)}
        aria-label={fill(pick(aria, locale), { credits: pack.credits, price: pack.price })}
        aria-describedby={withOutcome ? outcomeId : undefined}
      />
      {withOutcome ? (
        <span id={outcomeId} className={s.outcomeExact}>
          {outcomeText(pack, locale, true)}
        </span>
      ) : null}
    </label>
  )
}

export default function PackRow(props: PackRowProps) {
  return props.mode === 'select' ? <SelectRow {...props} /> : <BuyRow {...props} />
}
