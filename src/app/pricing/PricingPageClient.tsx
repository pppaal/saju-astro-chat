'use client'

import { useCallback, useState, useEffect, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import { useI18n } from '@/i18n/I18nProvider'
import { useRequireLogin } from '@/contexts/LoginModalContext'
import { isPlaceholderTranslation, toSafeFallbackText } from '@/i18n/utils'
import { useToast } from '@/components/site/Toast'
import { logger } from '@/lib/logger'
import { AccordionRow, AccordionRows } from '@/components/site/Accordion'
import { Facts } from '@/components/site/Article'
import { Button } from '@/components/site/Button'
import { Card, CardGrid } from '@/components/site/Card'
import { Pack, PackList } from '@/components/site/PackList'
import { Section } from '@/components/site/Section'
import { SideTitles } from '@/components/site/SideTitles'
import { StepSheet } from '@/components/site/StepSheet'
import {
  CREDIT_PACKS,
  BASE_CREDIT_PRICE_KRW,
  BONUS_CREDIT_EXPIRATION_MONTHS,
  getCreditPackDiscount,
  type CreditPackType,
} from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { fetchWithRetry } from '@/lib/http'
import { SSR_PRICING_KEYS } from './pricingCopyKeys'
import { RefundConsentModal } from '@/components/pricing/RefundConsentModal'
import { EmailCollectionModal } from '@/components/pricing/EmailCollectionModal'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'

interface CreditPackDisplay {
  id: CreditPackType
  nameKey: string
  price: number
  priceEn: number
  readings: number
  popular?: boolean
}

const creditPacks: CreditPackDisplay[] = (
  ['mini', 'standard', 'plus', 'mega', 'ultimate'] as CreditPackType[]
).map((packId) => ({
  id: packId,
  nameKey: packId,
  price: CREDIT_PACKS[packId].pricing.krw,
  priceEn: CREDIT_PACKS[packId].pricing.usd,
  readings: CREDIT_PACKS[packId].credits,
  popular: CREDIT_PACKS[packId].popular,
}))

const faqKeys = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8']
const PRICING_FALLBACKS: Record<string, string> = {
  paymentError:
    'We couldn’t open the payment page. Nothing was charged. Please try again in a moment.',
}
const SSR_PRICING_INDEX: Record<string, number> = SSR_PRICING_KEYS.reduce(
  (acc, key, idx) => {
    acc[key] = idx
    return acc
  },
  {} as Record<string, number>
)

type Locale = 'en' | 'ko'

interface PricingPageClientProps {
  initialLocale: Locale
  initialCopy: readonly string[]
  /** What the server writes between the packs and the questions. */
  children?: ReactNode
}

export default function PricingPageClient({
  initialLocale,
  initialCopy,
  children,
}: PricingPageClientProps) {
  const { locale: activeLocale, hydrated, t } = useI18n()
  const locale = activeLocale || initialLocale
  const isKo = locale === 'ko'
  const toast = useToast()
  // session.user.email 이 비어 있으면 결제 직전 EmailCollectionModal 을
  // 띄운다. update() 는 PATCH /api/me/email 성공 후 호출해 jwt 토큰을
  // 재발급시킨다 (이메일을 token.email 에 반영 → 후속 /api/checkout 의
  // session.user.email 가드 통과).
  const { data: session, status: authStatus, update: updateSession } = useSession()
  // 비로그인 결제 시도 → 바로 구글로 튕기지 않고 로그인 유도 모달(LoginRequiredModal)
  // 을 띄운다. 앱 다른 유료 액션(타로·상담사)과 동일한 UX.
  const requireLogin = useRequireLogin()
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [loadingCredit, setLoadingCredit] = useState<string | null>(null)
  // 전자상거래법 §17 ②항 5호 — 디지털 콘텐츠 청약철회 제한은 사용자가
  // 명시적으로 동의한 경우에만 적용된다. 이전엔 페이지 상단의 인라인 체크
  // 박스로 받았는데 사용자가 체크박스 인지 못한 채 결제 버튼 누르고 "결제가
  // 안 열린다" 로 보고하던 회귀가 잦았다 (silent disabled). 지금은 결제 버튼
  // 클릭 직후 RefundConsentModal 을 띄워, 동의 + 결제 진행을 한 흐름에 묶음.
  // pendingPack = 모달이 띄워진 결제 시도의 pack id; 모달의 confirm 시
  // 이 id 로 실제 checkout 호출.
  const [pendingPack, setPendingPack] = useState<CreditPackType | null>(null)
  // 이메일이 비어 있어 EmailCollectionModal 단계에 막힌 결제 시도의 pack
  // id. 이메일 저장 성공하면 이 값을 pendingPack 로 옮겨 RefundConsentModal
  // 로 진행.
  const [emailPendingPack, setEmailPendingPack] = useState<CreditPackType | null>(null)
  const baseCreditPriceUsd = CREDIT_PACKS.mini.perCreditUsd

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    try {
      // 저장소가 막힌 브라우저에선 getter 자체가 throw — 같은 try 안에서 읽어 페이지가 죽지 않게.
      const existingReturnUrl = localStorage.getItem('checkout_return_url')
      if (existingReturnUrl) {
        return
      }

      const referrer = document.referrer
      if (referrer) {
        const referrerUrl = new URL(referrer)
        const currentHost = window.location.host

        if (referrerUrl.host === currentHost) {
          const path = referrerUrl.pathname
          if (path !== '/pricing' && path !== '/success' && !path.startsWith('/auth')) {
            // 쿼리까지 보존해 결제 후 보던 화면으로 정확히 복귀.
            localStorage.setItem('checkout_return_url', path + referrerUrl.search)
          }
        }
      }
    } catch {
      // URL 파싱 실패 · 저장소 차단 시 무시 (복귀 주소 없이 결제 후 기본 화면으로)
    }
  }, [])

  const pt = useCallback(
    (key: string) => {
      const path = `pricing.${key}`
      const ssrValue = initialCopy[SSR_PRICING_INDEX[key]]
      const safeSsrValue =
        typeof ssrValue === 'string' && !isPlaceholderTranslation(ssrValue, path)
          ? ssrValue
          : undefined
      if (!hydrated) {
        if (safeSsrValue) {
          return safeSsrValue
        }
        return PRICING_FALLBACKS[key] || toSafeFallbackText(path)
      }

      const translated = t(path, PRICING_FALLBACKS[key])
      if (!isPlaceholderTranslation(translated, path)) {
        return translated
      }

      if (activeLocale === initialLocale && safeSsrValue) {
        return safeSsrValue
      }

      return PRICING_FALLBACKS[key] || toSafeFallbackText(path)
    },
    [activeLocale, hydrated, initialCopy, initialLocale, t]
  )

  const formatKrw = (value: number) => `₩${value.toLocaleString('ko-KR')}`
  const formatUsd = (value: number) => `$${value.toFixed(2)}`

  // 결제 시도 진입점 — 사용자가 카드의 [구매] 누름.
  // 0) 비로그인(게스트) → 구글 로그인 먼저. 결제·크레딧은 계정에 묶이므로
  //    로그인이 필수다. 구글 로그인은 이메일을 항상 주므로, 로그인 후엔
  //    이메일 모달 없이 바로 결제로 이어진다. (이전엔 게스트에게 이메일
  //    모달을 띄웠지만, 이메일 저장/결제 모두 로그인 가드라 막다른 길이었다.)
  // 1) 로그인했지만 session.user.email 이 비어 있으면(희귀: provider scope
  //    누락) → EmailCollectionModal 로 이메일 보충.
  // 2) email 있으면 → RefundConsentModal 로 진행.
  function handleBuyCredit(packId: CreditPackType) {
    if (authStatus !== 'authenticated') {
      // 로그인 유도 모달을 띄운다(바로 구글로 튕기지 않음). 로그인 후 이 페이지로
      // 복귀하도록 현재 URL 을 callbackUrl 로 넘긴다.
      requireLogin(typeof window !== 'undefined' ? window.location.href : undefined)
      return
    }
    const currentEmail = session?.user?.email?.trim()
    if (!currentEmail) {
      setEmailPendingPack(packId)
      return
    }
    setPendingPack(packId)
  }

  // EmailCollectionModal 에서 이메일 저장 성공 시 호출. 세션을 강제로
  // 새로고침해 token.email 이 반영된 뒤 RefundConsentModal 로 이어준다.
  // update() 가 새 token 을 받아오기 전에 RefundConsent → runCheckout 으로
  // 넘어가면 server side 세션이 아직 옛 token 을 들고 있을 수 있어
  // /api/checkout 에서 다시 invalid_email 로 reject 될 수 있다. 그래서
  // await 으로 갱신 완료를 기다린 뒤 setPendingPack 한다.
  async function handleEmailSaved(savedEmail: string) {
    const pack = emailPendingPack
    try {
      await updateSession({ email: savedEmail })
    } catch (err) {
      // update 실패해도 다음 결제 시도 시 fresh GET /api/auth/session 으로
      // 어차피 잡힌다. 사용자 흐름은 막지 않는다.
      logger.warn('[pricing] session update after email save failed', err)
    }
    setEmailPendingPack(null)
    if (pack) {
      setPendingPack(pack)
    }
  }

  // 실제 결제 — RefundConsentModal 의 confirm 콜백에서 호출.
  async function runCheckout(packId: CreditPackType) {
    setLoadingCredit(packId)
    setPendingPack(null)
    try {
      const res = await fetchWithRetry(
        '/api/checkout',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ creditPack: packId }),
        },
        {
          maxRetries: 2,
          timeoutMs: 15000,
        }
      )
      const data = await res.json().catch(() => null as unknown)
      // 서버는 withApiMiddleware 봉투로 `{ success: true, data: { url } }` 형태
      // 응답. 이전엔 data.url 만 봐서 항상 false → '결제 서비스 일시 불가' alert
      // 뜨고 stripe 페이지로 redirect 안 됨 (실제 응답은 200 정상). 봉투 안쪽
      // data.data.url 우선, 옛 직접 형태 data.url 도 폴백으로 지원.
      const obj = (data ?? {}) as Record<string, unknown>
      const inner = (obj.data ?? obj) as Record<string, unknown>
      const checkoutUrl =
        typeof inner.url === 'string'
          ? inner.url
          : typeof (obj as { url?: unknown }).url === 'string'
            ? (obj as { url: string }).url
            : null
      if (checkoutUrl) {
        // 결제 길목 계측 — Stripe 로 보내기 직전(keepalive 라 이동 중에도 전송).
        trackFunnelEvent('checkout_started', { source: 'pricing', pack: packId })
        window.location.href = checkoutUrl
      } else {
        // 디버그용 코드/HTTP status 는 logger 로만 남기고 (Sentry 등에서 추적),
        // 사용자에게는 도움이 안 되니 일반 안내 메시지만 노출.
        logger.warn('[checkout] error response', { status: res.status, data })
        toast.error(pt('paymentError'))
      }
    } catch (err) {
      logger.warn('[checkout] request failed', err)
      toast.error(pt('paymentError'))
    } finally {
      setLoadingCredit(null)
    }
  }

  return (
    <>
      {/* 동의는 구매 버튼을 누른 직후 RefundConsentModal 에서 받는다 (전상법 §17 ②항 5호 + EU CRD
          Art.16(m)). 이 화면에 체크박스를 두면 못 보고 "결제가 안 열린다"는 문의가 온다. */}
      <Section title={pt('creditPacks')} lead={pt('creditPacksDesc')}>
        <PackList>
          {creditPacks.map((pack) => {
            const discountPercent = getCreditPackDiscount(pack.id)

            return (
              <Pack
                key={pack.id}
                id={`pack-${pack.id}`}
                name={pt(`creditPackNames.${pack.nameKey}`)}
                mark={pack.popular ? pt('bestValue') : undefined}
                price={isKo ? formatKrw(pack.price) : formatUsd(pack.priceEn)}
                priceNote={isKo ? 'VAT 포함' : 'Tax included'}
                amount={pack.readings}
                unit={pt('readings')}
                rate={
                  <>
                    {pt('perReading')}{' '}
                    {isKo
                      ? `${formatKrw(CREDIT_PACKS[pack.id].perCreditKrw)}`
                      : `${formatUsd(CREDIT_PACKS[pack.id].perCreditUsd)}`}
                    {discountPercent > 0 && <strong> -{discountPercent}%</strong>}
                  </>
                }
              >
                <Button
                  kind={pack.popular ? 'main' : 'second'}
                  compact
                  data-testid={`buy-pack-${pack.id}`}
                  aria-describedby={`pack-${pack.id}`}
                  onClick={() => handleBuyCredit(pack.id)}
                  disabled={loadingCredit !== null}
                >
                  {loadingCredit === pack.id ? '...' : pt('buyNow')}
                </Button>
              </Pack>
            )
          })}
        </PackList>

        {/* 팩 바로 아래 정직한 한 줄 — 일회성·갱신 없음 + 크레딧 종류별 실제 만료 규칙.
            구매분: addBonusCredits 의 +3개월(= BONUS_CREDIT_EXPIRATION_MONTHS),
            가입 보너스: initializeUserCredits 의 +90일(signupBonus.ts 거울, 테스트로 대조). */}
        <p data-testid="packs-terms">
          {isKo
            ? `일회성 팩이에요 — 구독 없음, 자동 갱신 없음. 구매한 크레딧은 구매일로부터 ${BONUS_CREDIT_EXPIRATION_MONTHS}개월, 가입 보너스 ${SIGNUP_BONUS_CREDITS}크레딧은 가입일로부터 ${SIGNUP_BONUS_VALID_DAYS}일 동안 쓸 수 있어요.`
            : `One-time packs — no subscription, nothing renews. Purchased credits expire ${BONUS_CREDIT_EXPIRATION_MONTHS} months after purchase; the ${SIGNUP_BONUS_CREDITS} free sign-up credits expire ${SIGNUP_BONUS_VALID_DAYS} days after sign-up.`}
        </p>
        <Facts
          items={[
            isKo
              ? `기준 단가: 1 크레딧 ≈ ${formatKrw(BASE_CREDIT_PRICE_KRW)} (VAT 포함)`
              : `Reference rate: 1 credit ≈ ${formatUsd(baseCreditPriceUsd)} (tax included)`,
            isKo ? '모든 가격 VAT 포함' : 'All prices include tax',
          ]}
        />
      </Section>

      <SideTitles>
        {children}
        <Section title={pt('faq')}>
          <AccordionRows>
            {faqKeys.map((key, idx) => {
              const isOpen = openFaq === idx

              return (
                <AccordionRow
                  key={key}
                  id={`faq-question-${idx}`}
                  answerId={`faq-answer-${idx}`}
                  title={pt(`faqs.${key}`)}
                  open={isOpen}
                  onToggle={() => setOpenFaq(isOpen ? null : idx)}
                >
                  <p>{pt(`faqs.a${key.slice(1)}`)}</p>
                </AccordionRow>
              )
            })}
          </AccordionRows>
        </Section>
      </SideTitles>

      <CardGrid>
        <Card as="h2" art="lock" title={pt('guarantee')}>
          <p>{pt('guaranteeDesc')}</p>
        </Card>
        <Card
          as="h2"
          art="scales"
          title={isKo ? '사용한 만큼만 결제' : 'Pay only for what you use'}
        >
          <p>
            {isKo
              ? '구독도, 자동결제도, 깜짝 청구도 없습니다. 리딩이 필요할 때 팩을 구매하면 끝입니다.'
              : 'No subscription, no auto-renewal, no surprise charges. Buy a pack when you want a reading — that’s it.'}
          </p>
        </Card>
      </CardGrid>

      {/* 무료로 시작 — 로그인·크레딧 없이 바로 결과가 나오는 통합 리포트(/free 히어로와
          같은 목적지). '/' 는 로그인이 필요한 상담 채팅이라 '무료' 약속과 어긋났다. */}
      <StepSheet
        wide
        title={pt('ctaTitle')}
        text={pt('ctaSub')}
        button={{ href: '/integrated-report', label: pt('startFree') }}
        also={{ href: '/about', label: pt('learnMore') }}
      />

      {/* 이메일 보충 모달 — session.user.email 이 비어 있을 때만 노출.
          저장 성공 시 handleEmailSaved 에서 세션 갱신 후 RefundConsentModal
          로 이어준다. */}
      <EmailCollectionModal
        open={emailPendingPack !== null}
        onClose={() => setEmailPendingPack(null)}
        onSaved={(email) => {
          void handleEmailSaved(email)
        }}
        locale={isKo ? 'ko' : 'en'}
      />

      {/* 결제 직전 청약철회 제한 동의 모달. pendingPack 가 set 되면 노출.
          confirm 시 runCheckout 로 실제 Stripe 흐름 시작. */}
      <RefundConsentModal
        open={pendingPack !== null}
        onClose={() => setPendingPack(null)}
        onConfirm={() => {
          if (pendingPack) {
            void runCheckout(pendingPack)
          }
        }}
        productSummary={(() => {
          if (!pendingPack) return null
          const pack = creditPacks.find((p) => p.id === pendingPack)
          if (!pack) return null
          const price = isKo ? formatKrw(pack.price) : formatUsd(pack.priceEn)
          const label = pt(`creditPackNames.${pack.nameKey}`)
          return isKo
            ? `${label} · ${pack.readings} 크레딧 · ${price}`
            : `${label} · ${pack.readings} credits · ${price}`
        })()}
        locale={isKo ? 'ko' : 'en'}
      />
    </>
  )
}
