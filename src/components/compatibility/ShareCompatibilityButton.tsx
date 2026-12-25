'use client'

/**
 * ShareCompatibilityButton — 무료 궁합 결과를 SNS(인스타/카톡)용 1:1 이미지로
 * 만들어 공유/저장하고, 공개 링크(/r/[token])도 함께 제공한다.
 *
 * 흐름(타로 ShareTarotButton 과 동일): 클릭 → 화면 밖 CompatShareCard 를 잠깐
 * 마운트 → html-to-image 로 PNG 캡처 → 미리보기 모달에서 [링크로 공유](서버에
 * verdict 토큰 저장 → OG 이미지 동적 생성) / [이미지 공유](Web Share file) /
 * [이미지 저장]. 이미지·링크 모두 게스트 가능(무로그인 바이럴 루프).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as htmlToImage from 'html-to-image'
import { Button } from '@/components/site/Button'
import { TickField } from '@/components/site/Field'
import { ShareWindow, type LinkPhase } from '@/components/share/ShareWindow'
import styles from '@/components/share/share.module.css'
import { SHARE_WORDS } from '@/components/share/words'
import { apiFetch } from '@/lib/api'
import { logger } from '@/lib/logger'
import { makeShareQr } from '@/lib/share/qr'
import { withShareUtm } from '@/lib/share/shareUtm'
import {
  CompatShareCard,
  COMPAT_SHARE_CARD_SIZE,
  type CompatShareCardData,
} from './CompatShareCard'
import type { CompatInviter } from '@/lib/tarot/shareLink'
import { storySafeCompat } from '@/lib/share/storySafe'
import { StoryShareButton } from '@/components/share/StoryShareButton'
import { STORY_THEME_PAPER } from '@/components/share/StoryShareFrame'
import { trackFunnel } from '@/lib/metrics/trackFunnel'

export type CompatShareData = CompatShareCardData

export function ShareCompatibilityButton({
  data,
  inviter,
}: {
  data: CompatShareData
  /** 있으면(=공유자 출생정보) "친구가 나와의 궁합 보게 허용" 옵트인을 띄운다. */
  inviter?: CompatInviter
}) {
  const isKo = data.isKo
  // 기본 ON — 프리필(친구가 자기 생일만 넣으면 됨)이 바이럴 전환의 핵심이라 켜둔다.
  // 체크박스는 항상 보이고 문구에 "내 생년월일 포함"을 명시해 한 번에 끌 수 있다.
  const [allowInvite, setAllowInvite] = useState(true)
  const cardRef = useRef<HTMLDivElement>(null)
  // 'idle' | 'rendering'(캡처 중) | 'preview'(모달)
  const [phase, setPhase] = useState<'idle' | 'rendering' | 'preview'>('idle')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState<string | undefined>(undefined)
  // 링크 공유: 'idle' | 'creating' | 'copied'
  const [linkPhase, setLinkPhase] = useState<LinkPhase>('idle')
  // 더블클릭으로 토큰이 두 번 발급되지 않게 하는 동기 가드.
  const linkBusyRef = useRef(false)

  // 공개 공유 링크 발급(서버에 verdict 토큰 저장). 실패 시 null.
  const createShareUrl = useCallback(async (): Promise<string | null> => {
    try {
      const res = await apiFetch('/api/compatibility/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isKo,
          nameA: data.nameA,
          nameB: data.nameB,
          verdict: data.verdict,
          verdictTone: data.verdictTone,
          headline: data.headline || undefined,
          // 점수/등급을 링크에 실어 미리보기(OG/공개 페이지)에 큰 숫자 후크가 뜨게 한다.
          ...(typeof data.score === 'number' ? { score: data.score } : {}),
          ...(data.grade ? { grade: data.grade } : {}),
          // 옵트인 했을 때만 공유자 출생정보를 링크에 실어 2-player 프리필 활성화.
          ...(allowInvite && inviter ? { inviter } : {}),
        }),
      })
      const json = (await res.json().catch(() => null)) as { data?: { url?: string } } | null
      const url = json?.data?.url
      if (!res.ok || !url) {
        setError(isKo ? '링크를 만들지 못했어요.' : 'Could not create a link.')
        return null
      }
      return url
    } catch (err) {
      logger.error('[ShareCompat] link create failed', err instanceof Error ? err : undefined)
      setError(isKo ? '네트워크 오류가 발생했어요.' : 'A network error occurred.')
      return null
    }
  }, [isKo, data, allowInvite, inviter])

  // 링크 공유 — 토큰 발급 후 Web Share(url) 또는 클립보드 복사로 폴백.
  const handleShareLink = useCallback(async () => {
    if (linkBusyRef.current) return
    linkBusyRef.current = true
    setError(null)
    setLinkPhase('creating')
    try {
      const url = await createShareUrl()
      if (!url) return
      // 계측 분리 — 링크 공유(가장 바이럴)를 이미지 저장과 따로 잰다. 어느 경로가
      // 실제 재유입을 만드는지 알아야 다음 최적화 방향이 잡힌다.
      trackFunnel('compat_free.share_link')
      const shareText = data.verdict || `${data.nameA} & ${data.nameB}`
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: isKo ? 'DestinyPal 궁합' : 'DestinyPal Compatibility',
            text: shareText,
            url,
          })
          return
        } catch (err) {
          if ((err as Error & { name?: string })?.name === 'AbortError') return
          // 공유 취소가 아니면 클립보드 복사로 폴백.
        }
      }
      try {
        await navigator.clipboard.writeText(url)
        setLinkPhase('copied')
        setTimeout(() => setLinkPhase('idle'), 2000)
        return
      } catch {
        setError(isKo ? `링크: ${url}` : `Link: ${url}`)
      }
    } finally {
      linkBusyRef.current = false
      setLinkPhase((p) => (p === 'creating' ? 'idle' : p))
    }
  }, [createShareUrl, data, isKo])

  // object URL 누수 방지.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const capture = useCallback(async () => {
    const node = cardRef.current
    if (!node) return
    try {
      // QR(있으면) 을 먼저 디코드해 빈 칸 캡처 방지.
      if (qrDataUrl) {
        await new Promise<void>((res) => {
          const img = new Image()
          img.onload = () => res()
          img.onerror = () => res()
          img.src = qrDataUrl
        })
      }
      // 폰트/레이아웃 안정화를 위해 한 프레임 양보(외부 이미지 의존 없음).
      await new Promise((r) => requestAnimationFrame(() => r(null)))
      const out = await htmlToImage.toBlob(node, {
        width: COMPAT_SHARE_CARD_SIZE,
        height: COMPAT_SHARE_CARD_SIZE,
        pixelRatio: 1,
        cacheBust: true,
        backgroundColor: STORY_THEME_PAPER.background,
      })
      if (!out) throw new Error('toBlob returned null')
      const url = URL.createObjectURL(out)
      setBlob(out)
      setPreviewUrl(url)
      setPhase('preview')
    } catch (err) {
      logger.error('[ShareCompat] capture failed', err instanceof Error ? err : undefined)
      setError(
        isKo
          ? '이미지를 만들지 못했어요. 다시 시도해 주세요.'
          : 'Could not create the image. Please try again.'
      )
      setPhase('idle')
    }
  }, [isKo, qrDataUrl])

  // 'rendering' 단계에서 카드가 DOM 에 마운트된 뒤 캡처.
  useEffect(() => {
    if (phase !== 'rendering') return
    let cancelled = false
    void (async () => {
      await new Promise((r) => setTimeout(r, 30))
      if (!cancelled) await capture()
    })()
    return () => {
      cancelled = true
    }
  }, [phase, capture])

  const onClickShare = async () => {
    setError(null)
    trackFunnel('compat_free.share_clicked')
    // 캡처 전에 QR 을 먼저 만들어 카드에 실어 보낸다(무료 궁합 진입점으로 유입).
    setQrDataUrl(await makeShareQr(withShareUtm('/compatibility/free', 'compatibility-qr')))
    setPhase('rendering')
  }

  const closeModal = () => {
    setPhase('idle')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setBlob(null)
    setError(null)
    setLinkPhase('idle')
    linkBusyRef.current = false
  }

  const filename = `destinypal-compat-${data.nameA}-${data.nameB}.png`

  const handleNativeShare = async () => {
    if (!blob) return
    const file = new File([blob], filename, { type: 'image/png' })
    const shareData: ShareData = {
      files: [file],
      title: isKo ? 'DestinyPal 궁합 결과' : 'Our DestinyPal Compatibility',
      text: data.verdict || `${data.nameA} & ${data.nameB}`,
    }
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share(shareData)
        trackFunnel('compat_free.share_image')
        return
      }
    } catch (err) {
      const name = (err as Error & { name?: string })?.name
      if (name === 'AbortError') return
      logger.error('[ShareCompat] native share failed', err instanceof Error ? err : undefined)
    }
    handleDownload()
  }

  const handleDownload = () => {
    if (!previewUrl) return
    trackFunnel('compat_free.share_image')
    const a = document.createElement('a')
    a.href = previewUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const words = SHARE_WORDS[isKo ? 'ko' : 'en']

  return (
    <div>
      <Button
        kind="second"
        onClick={onClickShare}
        busy={phase === 'rendering'}
        busyLabel={words.opening}
      >
        {words.open}
      </Button>
      {error && phase !== 'preview' && (
        <p role="alert" className={styles.problem}>
          {error}
        </p>
      )}

      {/* 캡처용 화면 밖 카드 — rendering/preview 동안만 마운트. */}
      {phase !== 'idle' && (
        <div aria-hidden className={styles.studio}>
          <CompatShareCard ref={cardRef} data={{ ...data, qrDataUrl }} />
        </div>
      )}

      {phase === 'preview' && previewUrl && (
        <ShareWindow
          locale={isKo ? 'ko' : 'en'}
          title={isKo ? '우리 궁합 공유하기' : 'Share your match'}
          previewUrl={previewUrl}
          link={linkPhase}
          error={error}
          onLink={() => void handleShareLink()}
          onPicture={canNativeShare ? () => void handleNativeShare() : null}
          onSave={handleDownload}
          onClose={closeModal}
        >
          {/* 켜면 링크에 내 출생정보가 실려, 친구가 자기 생일만 넣고 바로
              "우리 궁합"을 본다(2-player 프리필). 기본 ON — 문구에 포함 사실을
              명시하고 체크박스로 언제든 끌 수 있다. */}
          {inviter && (
            <TickField checked={allowInvite} onChange={(e) => setAllowInvite(e.target.checked)}>
              {isKo
                ? '친구가 나와의 궁합을 바로 보게 하기 (내 생년월일이 링크에 포함돼요)'
                : 'Let friends check their match with me (your birth date is included in the link)'}
            </TickField>
          )}
          {/* 스토리용 9:16 — 두 사람 이름 대신 '나 / 너', 이름 섞인 한 줄 제외. */}
          <StoryShareButton
            kind="compatibility"
            isKo={isKo}
            theme={STORY_THEME_PAPER}
            card={<CompatShareCard data={storySafeCompat(data)} />}
            shareTitle={isKo ? 'DestinyPal 궁합' : 'Our DestinyPal Match'}
          />
        </ShareWindow>
      )}
    </div>
  )
}

export default ShareCompatibilityButton
