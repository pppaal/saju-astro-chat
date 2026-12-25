// What the page after a payment looks like. Counting, waiting and asking the server happen in page.tsx.
import { FactList } from '@/components/personal/FactList'
import { ButtonLink } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { SUPPORT_EMAIL } from '@/lib/config/contact'
import type { CreditPackType } from '@/lib/config/pricing'
import styles from './success.module.css'
import { SUCCESS_WORDS, type PaymentPhase } from './words'

interface PaymentViewProps {
  locale: SiteLocale
  phase: PaymentPhase
  /** From the address, so it can be anything. */
  pack: string | null
  /** 팩의 크레딧 수는 pricing.ts(SSOT)에서 온다. 모르는 팩이면 null. */
  credits: number | null
  /** 도착 직후의 잔액. */
  balance: number | null
  orderRef: string
  receiptEmail: string | null
  /** 크레딧 부족 창에서 결제로 넘어온 경우에만 있다. */
  returnUrl: string | null
}

export function PaymentView({
  locale,
  phase,
  pack,
  credits,
  balance,
  orderRef,
  receiptEmail,
  returnUrl,
}: PaymentViewProps) {
  const w = SUCCESS_WORDS[locale]
  const facts = [
    credits !== null && {
      label: w.facts.pack,
      value: `${w.packs[pack as CreditPackType]}, ${w.credits(credits)}`,
    },
    { label: w.facts.order, value: orderRef },
    receiptEmail && { label: w.facts.receipt, value: receiptEmail },
  ].filter((fact) => !!fact)

  // The order number is already in the e-mail, so nobody has to copy it.
  const mail =
    `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`${w.mail.subject} - ${orderRef}`)}` +
    `&body=${encodeURIComponent(`${w.mail.order}: ${orderRef}\n\n${w.mail.body}`)}`

  return (
    <SitePage
      locale={locale}
      action={null}
      art="coin"
      title={phase === 'arrived' && credits !== null ? w.arrived.added(credits) : w[phase].title}
      intro={
        <>
          <div aria-live="polite" className={styles.state}>
            {phase === 'waiting' && <Loading locale={locale} label={w.waiting.text} />}
            {phase === 'arrived' && (
              <>
                <FinishedLine />
                <p>
                  {w.arrived.text}
                  {balance !== null && ` ${w.balance(balance)}`}
                </p>
              </>
            )}
            {phase === 'timeout' && <p>{w.timeout.text}</p>}
          </div>
          <div className={styles.buttons}>
            {phase === 'timeout' && <ButtonLink href={mail}>{w.support}</ButtonLink>}
            {returnUrl && (
              <ButtonLink kind={phase === 'arrived' ? 'main' : 'second'} href={returnUrl}>
                {w.back}
              </ButtonLink>
            )}
            <ButtonLink kind={phase === 'arrived' && !returnUrl ? 'main' : 'second'} href="/">
              {w.home}
            </ButtonLink>
          </div>
          <FactList items={facts} />
        </>
      }
    />
  )
}

/** The pen line of the waiting sign, now drawn to its end. */
function FinishedLine() {
  return (
    <svg width="184" height="22" viewBox="0 0 184 22" fill="none" aria-hidden="true">
      <path d="M4 11c14-9 24 8 38 0s22-7 36 0 24 6 38-1 26-4 40 1 16 4 24 0" />
    </svg>
  )
}

/**
 * /success 를 결제 세션 없이 열었을 때의 중립 화면 — 결제 여부를 단정하지 않고, 크레딧은 결제가
 * 끝나면 계정에 자동으로 들어간다는 사실과 갈 곳(요금제·홈·문의)만 보여 준다.
 */
export function NoPaymentView({ locale }: { locale: SiteLocale }) {
  const w = SUCCESS_WORDS[locale]
  return (
    <SitePage
      locale={locale}
      action={null}
      art="lantern"
      title={w.noPayment.title}
      lead={w.noPayment.text}
      intro={
        <div data-testid="success-no-session">
          <div className={styles.buttons}>
            <ButtonLink href="/pricing">{w.noPayment.packs}</ButtonLink>
            <ButtonLink kind="second" href="/">
              {w.home}
            </ButtonLink>
          </div>
          <p>
            {w.noPayment.question}{' '}
            <TextLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</TextLink>
          </p>
        </div>
      }
    />
  )
}
