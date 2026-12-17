'use client'

// 카드 의미 페이지의 카드 그림 — 정지 포스터(~20KB)를 먼저 띄우고, 움직이는 원본
// (애니메이션 webp, 0.3~2.2MB)은 방문자가 카드를 누르거나(마우스면 올리면) 그때만 받는다.
// 예전엔 원본을 바로 띄워 카드 한 장에 2MB 넘게 받았고 LCP 도 느렸다(FX-06).
// '동작 줄이기'(prefers-reduced-motion) 사용자에겐 안내도, 움직이는 원본도 주지 않는다.

import { useCallback, useEffect, useRef, useState } from 'react'

export interface CardArtProps {
  posterSrc: string
  animatedSrc: string
  alt: string
  /** "카드를 누르면 움직여요" — 서버가 로케일(enabledLocale)로 고른 문구. */
  hint: string
  width?: number
  height?: number
}

export function CardArt({
  posterSrc,
  animatedSrc,
  alt,
  hint,
  width = 220,
  height = 330,
}: CardArtProps) {
  const [src, setSrc] = useState(posterSrc)
  const [reducedMotion, setReducedMotion] = useState(false)
  const requestedRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  const animate = useCallback(() => {
    if (reducedMotion || requestedRef.current) return
    requestedRef.current = true
    // 다 받은 뒤에 갈아끼운다 — 받는 동안엔 포스터가 그대로 보인다(빈칸 깜빡임 없음).
    const img = new window.Image()
    img.onload = () => setSrc(animatedSrc)
    img.onerror = () => {
      requestedRef.current = false
    }
    img.src = animatedSrc
  }, [animatedSrc, reducedMotion])

  const animated = src === animatedSrc
  return (
    <figure style={{ margin: '0 0 32px' }}>
      <button
        type="button"
        onClick={animate}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') animate()
        }}
        aria-label={reducedMotion || animated ? alt : `${alt} — ${hint}`}
        style={{
          display: 'block',
          padding: 0,
          border: 0,
          background: 'none',
          cursor: reducedMotion || animated ? 'default' : 'pointer',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          // LCP 후보 — 포스터는 작아서 바로 받는다.
          fetchPriority="high"
          decoding="async"
          style={{
            display: 'block',
            width,
            height: 'auto',
            borderRadius: 12,
            boxShadow: '0 10px 30px rgba(60,50,20,0.18)',
          }}
        />
      </button>
      {!reducedMotion && !animated && (
        <figcaption style={{ marginTop: 10, fontSize: 12.5, color: '#8a8474' }}>{hint}</figcaption>
      )}
    </figure>
  )
}
