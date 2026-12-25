'use client'

// 오늘의 타로 — 하루 1장 무료 "맛보기" 데일리. 재방문 습관 루프 + 매일 공유거리.
// GET 으로 오늘 카드가 이미 있으면 바로 보여주고, 없으면 "오늘의 카드 뽑기"
// 버튼 → POST 로 1장 뽑아 짧게 해석. 크레딧 차감 없음(서버에서 무료 처리).
//
// 일부러 얕게 보여준다: 한 줄 후크 + 2문장. 깊은 해석은 유료 리딩의 몫이라,
// 맨 아래 "질문하고 더 깊이 보기" CTA 로 전환을 유도한다.

import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { apiFetch } from '@/lib/api'
import { deviceTimeZone } from '@/lib/datetime/dayBasisShared'
import { tarotLogger } from '@/lib/logger'
import { CardFace } from '@/components/tarot/cards/CardFace'
import { ShareTarotButton } from '@/components/tarot/ShareTarotButton'
import { ReferralInviteButton } from '@/components/referral/ReferralInviteButton'
import { Loading } from '@/components/site/Loading'
import { Notice } from '@/components/site/Notice'
import { NEXT_STEPS } from '@/components/site/nextSteps'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { StepSheet } from '@/components/site/StepSheet'
import site from '@/components/site/site.module.css'
import { findCardImageBySavedName } from '@/lib/tarot/cardNameIndex'
import { bumpStreakForToday } from '@/lib/tarot/dailyStreak'
import { cleanShareHook, pickKeyMessage } from '@/components/tarot/shareCardData'
import type { ShareCardData } from '@/components/tarot/TarotShareCard'
import styles from './daily.module.css'
import { DAILY_WORDS } from './words'

interface DailyReading {
  date: string
  card: { name: string; nameKo: string; isReversed: boolean; image: string }
  hook: string
  message: string
}

// 로그인 없이도 "오늘의 카드"가 같은 기기에선 같은 1장으로 고정되게, 안정적
// 게스트 id 를 localStorage 에 두고 요청 헤더로 보낸다(서버 캐시·결정적 추첨 키).
function getGuestId(): string {
  if (typeof window === 'undefined') return ''
  try {
    let g = localStorage.getItem('dp_guest')
    if (!g || !/^[A-Za-z0-9_-]{8,64}$/.test(g)) {
      const rnd = (
        globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
      ).replace(/-/g, '')
      g = rnd.slice(0, 24)
      localStorage.setItem('dp_guest', g)
    }
    return g
  } catch {
    return ''
  }
}

// 카드는 보는 사람의 자정에 바뀐다 — 기기 타임존을 함께 보낸다(서버가 검사하고 날짜를 센다).
function dailyHeaders(): Record<string, string> {
  const g = getGuestId()
  const tz = deviceTimeZone()
  return { ...(g ? { 'x-dp-guest': g } : {}), ...(tz ? { 'x-dp-tz': tz } : {}) }
}

export default function DailyTarotPage() {
  const { locale } = useI18n()
  const isKo = locale === 'ko'
  const words = DAILY_WORDS[locale]
  const step = NEXT_STEPS.cards[locale]
  const [reading, setReading] = useState<DailyReading | null>(null)
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(true)
  /** 'offline': the request itself never arrived. */
  const [error, setError] = useState<'failed' | 'offline' | null>(null)
  const [streak, setStreak] = useState<number | null>(null)

  const draw = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const res = await apiFetch('/api/tarot/daily', { method: 'POST', headers: dailyHeaders() })
      const json = (await res.json().catch(() => null)) as {
        data?: { reading?: DailyReading }
      } | null
      const r = json?.data?.reading
      if (!res.ok || !r) {
        setError('failed')
        return
      }
      setReading(r)
    } catch (err) {
      tarotLogger.error('[daily] draw failed', err instanceof Error ? err : undefined)
      setError('offline')
    } finally {
      setLoading(false)
    }
  }, [])

  // 마운트: 오늘 카드가 있으면 바로 보여주고, 없으면 *자동으로* 뽑는다.
  // (진입 칩 → 페이지 → 또 "뽑기" 버튼 누르는 중복 단계 제거: 들어오면 바로 로딩→결과.)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await apiFetch('/api/tarot/daily', { method: 'GET', headers: dailyHeaders() })
        const json = (await res.json().catch(() => null)) as {
          data?: { ready?: boolean; reading?: DailyReading }
        } | null
        const data = json?.data
        if (cancelled) return
        if (data?.ready && data.reading) {
          setReading(data.reading)
          setChecking(false)
          return
        }
        // 아직 안 뽑음 → 자동 뽑기로 바로 결과까지.
        void draw()
        setChecking(false)
      } catch {
        if (!cancelled) setChecking(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [draw])

  // 오늘 카드를 보게 되면(캐시/신규 무관) 연속 뽑기 스트릭을 갱신한다.
  useEffect(() => {
    if (!reading?.date) return
    const n = bumpStreakForToday(reading.date)
    if (n > 0) setStreak(n)
  }, [reading?.date])

  // 공유 카드 상단 라벨이 이미 "오늘의 타로"라, 질문/푸터까지 같은 문구를 쓰면
  // 한 카드에 "오늘의 타로"가 세 번 박힌다. 질문은 날짜로, 푸터는 "오늘의 카드"로
  // 바꿔 중복을 없앤다.
  const dateLabel = reading
    ? new Date(`${reading.date}T00:00:00`).toLocaleDateString(isKo ? 'ko-KR' : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : ''
  // 데일리 라우트는 hook 을 날것으로 저장한다. 공유 카드(이미지)에선 일반 리딩과
  // 동일하게 정리한다: 마크다운/따옴표 제거 + 길이 컷(cleanShareHook). 비면
  // 본문 첫 문장으로 폴백. 이미지에 별표·따옴표가 그대로 박히는 걸 막는다.
  const dailyHook = reading ? cleanShareHook(reading.hook) : ''
  const shareData: ShareCardData | null = reading
    ? {
        question: dateLabel,
        spreadTitle: words.picture.spread,
        cards: [
          {
            image: reading.card.image,
            name: isKo ? reading.card.nameKo || reading.card.name : reading.card.name,
            isReversed: reading.card.isReversed,
          },
        ],
        keyMessage: dailyHook || pickKeyMessage(reading.message),
        // 데일리만 상단 라벨을 "오늘의 타로"로(일반 리딩은 "타로 리딩" 기본값).
        eyebrow: words.picture.eyebrow,
        // 티저(본문 발췌)는 싣지 않는다 — 공유 이미지에서 "…"로 잘린 본문은
        // 궁금증 갭이 아니라 "미완성"으로 읽힌다(스크린샷엔 클릭할 대상이 없음).
        // 카드엔 완결된 후크 한 줄만. 본문은 페이지/유료 리딩에서 읽게 한다.
        isKo,
      }
    : null

  const cardName = reading
    ? isKo
      ? reading.card.nameKo || reading.card.name
      : reading.card.name
    : ''

  return (
    <SitePage locale={locale} title={words.title} lead={words.lead}>
      {checking || loading ? (
        <div className={styles.wait}>
          <Loading locale={locale} label={words.drawing} />
        </div>
      ) : !reading ? (
        // 자동 뽑기가 실패한 경우에만 노출 — 재시도.
        <div className={styles.wait}>
          <Notice
            kind={error === 'offline' ? 'offline' : 'error'}
            locale={locale}
            title={words.failed.title}
            text={error === 'offline' ? words.failed.offline : words.failed.text}
            actions={[{ label: words.failed.again, onClick: () => void draw() }]}
          />
        </div>
      ) : (
        <>
          <div className={styles.today}>
            <div>
              <div className={styles.card}>
                <CardFace
                  cardId={findCardImageBySavedName(reading.card, 0).id}
                  size="large"
                  alt=""
                  reversed={reading.card.isReversed}
                  first
                />
              </div>
              <p className={styles.name}>
                {reading.card.isReversed ? words.reversed(cardName) : cardName}
              </p>
            </div>
            <div className={styles.words}>
              {reading.hook ? <h2 className={site.h2}>{reading.hook}</h2> : null}
              {reading.message ? (
                <p className={styles.message}>
                  {/* 한 문단으로 흐르게 — 모델이 넣은 줄바꿈/빈 줄은 한 칸으로 정리(뚝뚝 끊김 방지). */}
                  {reading.message.replace(/\s*\n+\s*/g, ' ').trim()}
                </p>
              ) : null}
              {/* 연속 뽑기 스트릭 — 재방문 습관 루프. 2일부터 노출("연속"이 자연스럽게). */}
              <p className={styles.note}>
                {streak && streak >= 2 ? `${words.streak(streak)}. ` : null}
                {words.tomorrow}
              </p>
            </div>
          </div>

          {shareData ? (
            <Section title={words.share.title} lead={words.share.text}>
              <div className={styles.send}>
                <ShareTarotButton data={shareData} language={locale} body={reading.message} />
                {/* 결과 자랑과 별개로 "친구 데려오면 크레딧" 동기 — 로그인 유저만 렌더됨.
                    게스트 로그인 안내는 끈다: 오늘의 카드는 게스트 id 로 뽑혀, 로그인하고 오면
                    사용자 id 로 다시 뽑혀 다른 카드가 된다(api/tarot/daily resolveDailyId). */}
                <ReferralInviteButton isKo={isKo} guestSignIn={false} />
              </div>
            </Section>
          ) : null}

          {/* 맛보기의 핵심 — 더 깊은 해석은 유료 리딩으로. */}
          <StepSheet
            title={step.title}
            text={words.next}
            button={{ href: NEXT_STEPS.cards.href, label: step.button }}
            note={step.note}
            wide
          />
        </>
      )}
    </SitePage>
  )
}
