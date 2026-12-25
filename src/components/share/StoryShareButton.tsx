'use client'

/**
 * StoryShareButton — 공유 미리보기 모달 안의 "스토리용(9:16)" 옵션.
 *
 * 누르면 화면 밖에 StoryShareFrame(1080×1920) + 스토리 안전 카드(이름·생년월일
 * 없음, src/lib/share/storySafe.ts)를 잠깐 마운트 → html-to-image 로 PNG 캡처 →
 * 세로 미리보기에서 [스토리에 공유](Web Share API, 파일) / [이미지 저장].
 * 전부 클라이언트에서 끝난다(서버·스토리지 없음, 게스트 가능).
 *
 * iOS 는 navigator.share 가 "새 사용자 탭" 안에서만 열리므로 캡처가 끝난 뒤
 * 사용자가 공유 버튼을 한 번 더 누르는 2단계로 둔다.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as htmlToImage from 'html-to-image'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { logger } from '@/lib/logger'
import type { ShareKind } from '@/lib/share/shareUtm'
import {
  STORY_HEIGHT,
  STORY_WIDTH,
  shareBrandDomain,
  storyBrandHandle,
} from '@/lib/share/storyBrand'
import styles from './share.module.css'
import { StoryShareFrame, type StoryTheme } from './StoryShareFrame'
import { SHARE_WORDS } from './words'

export interface StoryShareButtonProps {
  kind: ShareKind
  isKo: boolean
  theme: StoryTheme
  /** 1080 정사각 카드 — 반드시 storySafe* 로 거른 데이터로 렌더한 것. */
  card: React.ReactNode
  /** 캡처 전에 미리 디코드할 이미지(카드 그림 등). 로고는 자동 포함. */
  preload?: string[]
  /** 공유 시트 제목. */
  shareTitle: string
}

async function preloadImages(srcs: string[]): Promise<void> {
  await Promise.all(
    srcs.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image()
          img.onload = () => resolve()
          img.onerror = () => resolve()
          img.src = src
        })
    )
  )
}

type Phase = 'idle' | 'rendering' | 'ready'

export function StoryShareButton({
  kind,
  isKo,
  theme,
  card,
  preload,
  shareTitle,
}: StoryShareButtonProps) {
  const { story: words, close: closeLabel, save: saveLabel } = SHARE_WORDS[isKo ? 'ko' : 'en']
  const frameRef = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const capture = useCallback(async () => {
    const node = frameRef.current
    if (!node) return
    try {
      await preloadImages(['/logo/logo.png', ...(preload ?? [])])
      await new Promise((r) => requestAnimationFrame(() => r(null)))
      const out = await htmlToImage.toBlob(node, {
        width: STORY_WIDTH,
        height: STORY_HEIGHT,
        pixelRatio: 1,
        cacheBust: true,
        backgroundColor: theme.background,
      })
      if (!out) throw new Error('toBlob returned null')
      setBlob(out)
      setPreviewUrl(URL.createObjectURL(out))
      setPhase('ready')
    } catch (err) {
      logger.error('[StoryShare] capture failed', err instanceof Error ? err : undefined)
      setError(words.failed)
      setPhase('idle')
    }
  }, [preload, theme.background, words])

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

  const start = () => {
    setError(null)
    setPhase('rendering')
  }

  const close = () => {
    setPhase('idle')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setBlob(null)
  }

  const filename = `destinypal-${kind}-story-${Date.now()}.png`

  const handleDownload = () => {
    if (!previewUrl) return
    const a = document.createElement('a')
    a.href = previewUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const handleShare = async () => {
    if (!blob) return
    const file = new File([blob], filename, { type: 'image/png' })
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: shareTitle })
        return
      }
    } catch (err) {
      if ((err as Error & { name?: string })?.name === 'AbortError') return
      logger.error('[StoryShare] native share failed', err instanceof Error ? err : undefined)
    }
    handleDownload()
  }

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <div>
      <Button kind="quiet" onClick={start} busy={phase === 'rendering'} busyLabel={words.opening}>
        {words.open}
      </Button>
      {error ? (
        <p role="alert" className={styles.problem}>
          {error}
        </p>
      ) : null}

      {/* 캡처용 화면 밖 프레임 — rendering/ready 동안만 마운트. */}
      {phase !== 'idle' ? (
        <div aria-hidden className={styles.studio}>
          <StoryShareFrame
            ref={frameRef}
            theme={theme}
            domain={shareBrandDomain()}
            handle={storyBrandHandle()}
          >
            {card}
          </StoryShareFrame>
        </div>
      ) : null}

      {phase === 'ready' && previewUrl ? (
        <Dialog
          title={words.title}
          text={words.text}
          cross={closeLabel}
          onClose={close}
          actions={
            <>
              {canNativeShare ? (
                <Button onClick={() => void handleShare()}>{words.share}</Button>
              ) : null}
              <Button kind={canNativeShare ? 'second' : 'main'} onClick={handleDownload}>
                {saveLabel}
              </Button>
            </>
          }
        >
          <div className={styles.preview}>
            {/* eslint-disable-next-line @next/next/no-img-element -- made on this device a moment ago */}
            <img src={previewUrl} alt={words.title} width={STORY_WIDTH} height={STORY_HEIGHT} />
          </div>
        </Dialog>
      ) : null}
    </div>
  )
}

export default StoryShareButton
