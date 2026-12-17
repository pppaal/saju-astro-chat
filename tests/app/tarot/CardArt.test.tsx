/**
 * 카드 의미 페이지 카드 그림(FX-06) — 정지 포스터 먼저, 움직이는 원본은 누를 때만.
 */
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { CardArt } from '@/app/tarot/cards/[slug]/CardArt'

const POSTER = '/images/tarot/posters/13-death.webp'
const ANIMATED = '/images/tarot/13-death.webp'

function stubMatchMedia(reduce: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: reduce,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia
}

describe('CardArt', () => {
  const RealImage = window.Image
  afterEach(() => {
    cleanup()
    window.Image = RealImage
  })

  it('처음엔 포스터만 받고, 누르면 원본을 받은 뒤 갈아끼운다', async () => {
    stubMatchMedia(false)
    const loads: Array<{ src: string; onload: (() => void) | null }> = []
    class SpyImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(v: string) {
        loads.push(this as unknown as { src: string; onload: (() => void) | null })
        ;(this as unknown as { _src: string })._src = v
      }
    }
    // @ts-expect-error — test double
    window.Image = SpyImage
    render(
      <CardArt
        posterSrc={POSTER}
        animatedSrc={ANIMATED}
        alt="Death tarot card"
        hint="Tap the card to see it move"
      />
    )
    const img = screen.getByRole('img', { name: 'Death tarot card' })
    expect(img.getAttribute('src')).toBe(POSTER)
    expect(screen.getByText('Tap the card to see it move')).toBeInTheDocument()
    expect(loads).toHaveLength(0)

    fireEvent.click(screen.getByRole('button'))
    expect(loads).toHaveLength(1)
    expect((loads[0] as unknown as { _src: string })._src).toBe(ANIMATED)
    // 다 받기 전엔 포스터 유지
    expect(img.getAttribute('src')).toBe(POSTER)
    await act(async () => loads[0].onload?.())
    expect(screen.getByRole('img', { name: 'Death tarot card' }).getAttribute('src')).toBe(ANIMATED)
    expect(screen.queryByText('Tap the card to see it move')).toBeNull()
  })

  it('동작 줄이기(reduced motion) 사용자: 안내 없음, 눌러도 원본을 받지 않는다', () => {
    stubMatchMedia(true)
    const requested: string[] = []
    class SpyImage {
      set src(v: string) {
        requested.push(v)
      }
    }
    // @ts-expect-error — test double
    window.Image = SpyImage
    render(
      <CardArt
        posterSrc={POSTER}
        animatedSrc={ANIMATED}
        alt="Death tarot card"
        hint="Tap the card to see it move"
      />
    )
    expect(screen.queryByText('Tap the card to see it move')).toBeNull()
    fireEvent.click(screen.getByRole('button'))
    expect(requested).toEqual([])
    expect(screen.getByRole('img').getAttribute('src')).toBe(POSTER)
  })
})
