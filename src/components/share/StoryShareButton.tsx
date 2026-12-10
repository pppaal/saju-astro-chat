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
import { Download, Loader2, Share2, Smartphone, X } from 'lucide-react'
import { logger } from '@/lib/logger'
import type { ShareKind } from '@/lib/share/shareUtm'
import {
  STORY_HEIGHT,
  STORY_WIDTH,
  shareBrandDomain,
  storyBrandHandle,
} from '@/lib/share/storyBrand'
import { StoryShareFrame, type StoryTheme } from './StoryShareFrame'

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
      setError(
        isKo
          ? '스토리 이미지를 만들지 못했어요. 다시 시도해 주세요.'
          : 'Could not create the story image. Please try again.'
      )
      setPhase('idle')
    }
  }, [preload, theme.background, isKo])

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
    <>
      <button
        type="button"
        onClick={start}
        disabled={phase === 'rendering'}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        style={{
          background: 'transparent',
          border: `1px dashed ${theme.accent}80`,
          color: theme.accent,
        }}
      >
        {phase === 'rendering' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Smartphone className="w-4 h-4" />
        )}
        {phase === 'rendering'
          ? isKo
            ? '스토리 이미지 만드는 중…'
            : 'Making story image…'
          : isKo
            ? '스토리용 (9:16)'
            : 'Story size (9:16)'}
      </button>
      {error ? <p className="mt-1 text-[11px] text-center text-rose-300/80">{error}</p> : null}

      {/* 캡처용 화면 밖 프레임 — rendering/ready 동안만 마운트. */}
      {phase !== 'idle' ? (
        <div
          aria-hidden
          style={{
            position: 'fixed',
            top: 0,
            left: -99999,
            width: STORY_WIDTH,
            height: STORY_HEIGHT,
            pointerEvents: 'none',
            opacity: 0,
            zIndex: -1,
          }}
        >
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isKo ? '스토리 이미지 미리보기' : 'Story image preview'}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ background: 'rgba(7, 9, 26, 0.92)', backdropFilter: 'blur(6px)' }}
          onClick={close}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xs rounded-2xl border p-4"
            style={{
              background: 'rgba(17, 24, 39, 0.96)',
              borderColor: `${theme.accent}59`,
              boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
            }}
          >
            <button
              type="button"
              onClick={close}
              aria-label={isKo ? '닫기' : 'Close'}
              className="absolute top-3 right-3 p-1.5 rounded-full transition-colors"
              style={{ background: 'rgba(30,41,59,0.9)', color: '#e2e8f0' }}
            >
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={isKo ? '스토리 이미지 미리보기' : 'Story image preview'}
              className="mx-auto mb-3 rounded-xl"
              style={{ aspectRatio: '9 / 16', maxHeight: '58vh', width: 'auto' }}
            />
            <div className="flex gap-2">
              {canNativeShare ? (
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium"
                  style={{ background: theme.accent, color: theme.onAccent }}
                >
                  <Share2 className="w-4 h-4" />
                  {isKo ? '스토리에 공유' : 'Share to story'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleDownload}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium"
                style={{
                  background: canNativeShare ? 'transparent' : theme.accent,
                  border: `1px solid ${theme.accent}66`,
                  color: canNativeShare ? theme.accent : theme.onAccent,
                }}
              >
                <Download className="w-4 h-4" />
                {isKo ? '이미지 저장' : 'Save image'}
              </button>
            </div>
            <p className="mt-3 text-[11px] text-center" style={{ color: theme.muted }}>
              {isKo
                ? '저장한 세로 이미지를 인스타그램·스레드 스토리에 올려보세요.'
                : 'Add the saved image to your Instagram or Threads story.'}
            </p>
          </div>
        </div>
      ) : null}
    </>
  )
}

export default StoryShareButton
