/**
 * 뽑힌 카드 앞면만 받기(FX-06) + 정지 포스터 파일 존재 확인.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  preloadDrawnCardImages,
  __resetCardImagePreloadForTests,
} from '@/lib/tarot/cardImagePreload'
import { getCardImagePath, getCardPosterPath } from '@/lib/tarot/tarot.types'

describe('preloadDrawnCardImages', () => {
  const RealImage = window.Image
  let requested: string[] = []
  beforeEach(() => {
    requested = []
    __resetCardImagePreloadForTests()
    class SpyImage {
      decoding = ''
      set src(v: string) {
        requested.push(v)
      }
    }
    // @ts-expect-error — test double
    window.Image = SpyImage
  })
  afterEach(() => {
    window.Image = RealImage
  })

  it('뽑힌 카드 앞면만, 한 번씩만 요청한다', () => {
    const drawn = [{ card: { id: 0 } }, { card: { id: 13 } }, { card: { id: 77 } }]
    expect(preloadDrawnCardImages(drawn)).toEqual([
      getCardImagePath(0),
      getCardImagePath(13),
      getCardImagePath(77),
    ])
    expect(requested).toHaveLength(3)
    // 같은 카드가 다시 나와도 중복 요청 없음
    preloadDrawnCardImages([{ card: { id: 13 } }])
    expect(requested).toHaveLength(3)
  })
})

describe('정지 포스터(scripts/build-tarot-posters.mjs 산출물)', () => {
  it('78장 모두 포스터가 있고, 각각 60KB 미만이다(원본은 0.3~2.2MB 애니메이션)', () => {
    for (let id = 0; id < 78; id++) {
      const poster = getCardPosterPath(id)
      expect(poster).toMatch(/^\/images\/tarot\/posters\/.+\.webp$/)
      const file = resolve(__dirname, '../../../public', `.${poster}`)
      expect(existsSync(file), poster).toBe(true)
      expect(statSync(file).size).toBeLessThan(60 * 1024)
    }
  })
})
