import { describe, it, expect, afterAll, afterEach, beforeEach, vi } from 'vitest'
import { EventEmitter } from 'events'
import { writeFile } from 'fs/promises'

const { spawnMock, putMock } = vi.hoisted(() => ({
  spawnMock: vi.fn(),
  putMock: vi.fn(),
}))

// 노드 내장 모듈은 'node:' 접두로 해석된다 — 두 이름 모두 막아 실제 ffmpeg 가 돌지 않게.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>()
  return { ...actual, default: { ...actual, spawn: spawnMock }, spawn: spawnMock }
})
vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>()
  return { ...actual, default: { ...actual, spawn: spawnMock }, spawn: spawnMock }
})
vi.mock('@vercel/blob', () => ({ put: putMock }))

import {
  buildKineticReelArgs,
  buildReelArgs,
  isVideoConfigured,
  killLiveFfmpeg,
  renderCardReel,
  renderKineticReel,
} from '@/lib/social/video'

// 진짜 ffmpeg 는 33바이트 가짜 PNG 를 받으면 끝나지 않고 CPU·메모리를 먹는 고아로 남는다.
// spawn 은 위에서 모킹했고, 가짜 프로세스(fakeFfmpeg)를 안 깐 테스트가 spawn 하면 크게 실패시킨다.
function blockRealSpawn() {
  spawnMock.mockReset()
  spawnMock.mockImplementation(() => {
    throw new Error('unit tests must not spawn ffmpeg — call fakeFfmpeg() first')
  })
}

afterAll(() => {
  // 모킹된 spawn 은 pid 가 없다 — 등록된 실제 ffmpeg 그룹이 하나도 없어야 한다.
  expect(killLiveFfmpeg()).toBe(0)
})

const saved = { ...process.env }
afterEach(() => {
  process.env.SOCIAL_VIDEO = saved.SOCIAL_VIDEO
  process.env.BLOB_READ_WRITE_TOKEN = saved.BLOB_READ_WRITE_TOKEN
  if (saved.SOCIAL_VIDEO === undefined) delete process.env.SOCIAL_VIDEO
  if (saved.BLOB_READ_WRITE_TOKEN === undefined) delete process.env.BLOB_READ_WRITE_TOKEN
})

describe('isVideoConfigured', () => {
  it('SOCIAL_VIDEO=on + Blob 토큰 둘 다 있어야 켜진다 (기본 off — 기존 이미지 발행 유지)', () => {
    delete process.env.SOCIAL_VIDEO
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    expect(isVideoConfigured()).toBe(false)

    process.env.SOCIAL_VIDEO = 'on'
    delete process.env.BLOB_READ_WRITE_TOKEN
    expect(isVideoConfigured()).toBe(false)

    process.env.SOCIAL_VIDEO = 'on'
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    expect(isVideoConfigured()).toBe(true)
  })
})

describe('buildReelArgs', () => {
  const args = buildReelArgs('/tmp/in.png', '/tmp/out.mp4')

  it('릴스 규격을 강제한다 — 9:16 패딩 + 8초(192프레임@24fps) + H.264/yuv420p', () => {
    const filter = args[args.indexOf('-filter_complex') + 1]
    expect(filter).toContain('pad=1080:1920')
    expect(filter).toContain('d=192')
    expect(filter).toContain('fps=24')
    expect(filter).toContain('format=yuv420p')
    expect(args).toContain('libx264')
    expect(args[args.indexOf('-frames:v') + 1]).toBe('192')
  })

  it('모바일/Meta 호환 faststart + 입력/출력 경로가 그대로 들어간다', () => {
    expect(args).toContain('+faststart')
    expect(args[args.indexOf('-i') + 1]).toBe('/tmp/in.png')
    expect(args[args.length - 1]).toBe('/tmp/out.mp4')
  })
})

describe('buildKineticReelArgs', () => {
  const frames = ['/t/b0.png', '/t/b1.png', '/t/b2.png', '/t/b3.png', '/t/b4.png']
  const seconds = [2.0, 2.2, 2.4, 1.8, 1.6] // 합 10초
  const args = buildKineticReelArgs(frames, seconds, '/t/out.mp4')
  const filter = args[args.indexOf('-filter_complex') + 1]
  const chains = filter.split(';')

  it('비트마다 입력 1개 — 순서 그대로, 출력 경로는 마지막', () => {
    const inputs = args.flatMap((a, i) => (a === '-i' ? [args[i + 1]] : []))
    expect(inputs).toEqual(frames)
    expect(args[args.length - 1]).toBe('/t/out.mp4')
  })

  it('1080x1920 · 30fps · 슬로우줌(1.0→1.06) · H.264 yuv420p · faststart · 무음', () => {
    expect(filter).toContain('color=c=0x0d0b14:s=1080x1920:r=30:d=10.000[base]')
    expect(filter.match(/zoompan=/g)).toHaveLength(5)
    expect(filter.match(/s=1080x1920:fps=30/g)).toHaveLength(5)
    expect(filter).toContain("z='1+0.06*on/")
    expect(args[args.indexOf('-map') + 1]).toBe('[vout]')
    expect(args[args.indexOf('-r') + 1]).toBe('30')
    expect(args[args.indexOf('-c:v') + 1]).toBe('libx264')
    expect(args[args.indexOf('-pix_fmt') + 1]).toBe('yuv420p')
    expect(args[args.indexOf('-movflags') + 1]).toBe('+faststart')
    expect(args).toContain('-an')
  })

  it('비트 사이 0.4초 크로스페이드 — 첫 비트 외 전부 알파 페이드인, 순서대로 overlay', () => {
    expect(filter.match(/fade=t=in:st=0:d=0\.4:alpha=1/g)).toHaveLength(4)
    expect(chains.find((c) => c.startsWith('[0:v]'))).not.toContain('fade=')
    const overlays = chains.filter((c) => c.includes('overlay='))
    expect(overlays).toEqual([
      '[base][c0]overlay=eof_action=pass[o0]',
      '[o0][c1]overlay=eof_action=pass[o1]',
      '[o1][c2]overlay=eof_action=pass[o2]',
      '[o2][c3]overlay=eof_action=pass[o3]',
      '[o3][c4]overlay=eof_action=pass[o4]',
    ])
  })

  it('페이드 시작 시각 = 누적 클립 길이 − 0.4초 × 순번, 총 길이 = Σseconds (8~12초)', () => {
    const clipSec = chains
      .filter((c) => c.includes('zoompan='))
      .map((c) => Number(/:d=(\d+):s=/.exec(c)![1]) / 30)
    const offsets = chains
      .filter((c) => c.includes('setpts='))
      .map((c) => Number(/STARTPTS\+([\d.]+)\/TB/.exec(c)![1]))
    let cum = 0
    const expected = clipSec.map((d, k) => {
      const o = cum - 0.4 * k
      cum += d
      return o
    })
    expected.forEach((o, k) => expect(offsets[k]).toBeCloseTo(o, 6))
    // 비트 k 의 페이드는 앞 비트들의 seconds 합에서 시작한다.
    expect(offsets).toEqual([0, 2, 4.2, 6.6, 8.4])

    const totalFrames = Number(args[args.indexOf('-frames:v') + 1])
    expect(totalFrames).toBe(300)
    const total = totalFrames / 30
    expect(total).toBeCloseTo(
      seconds.reduce((a, b) => a + b, 0),
      6
    )
    expect(total).toBeGreaterThanOrEqual(8)
    expect(total).toBeLessThanOrEqual(12)
  })

  it('짧은/긴 비트 조합도 총 길이가 Σseconds 로 맞는다', () => {
    const s = [1.2, 3.0, 1.2, 3.0, 1.2, 1.4] // 11초
    const a = buildKineticReelArgs(
      s.map((_, i) => `/t/${i}.png`),
      s,
      '/t/o.mp4'
    )
    expect(Number(a[a.indexOf('-frames:v') + 1])).toBe(330)
  })
})

/* ===================== 렌더(ffmpeg/Blob/fetch 모킹) ===================== */

function pngHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(33))
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  const view = new DataView(out.buffer)
  view.setUint32(8, 13)
  out.set([0x49, 0x48, 0x44, 0x52], 12) // 'IHDR'
  view.setUint32(16, width)
  view.setUint32(20, height)
  return out
}

function fakeFfmpeg(exitCode = 0) {
  spawnMock.mockImplementation((_bin: string, args: string[]) => {
    const proc = new EventEmitter() as EventEmitter & { stderr: EventEmitter; kill: () => void }
    proc.stderr = new EventEmitter()
    proc.kill = vi.fn()
    setTimeout(async () => {
      if (exitCode === 0) await writeFile(args[args.length - 1], 'fake-mp4')
      else proc.stderr.emit('data', Buffer.from('boom'))
      proc.emit('close', exitCode)
    }, 0)
    return proc
  })
}

const fetchMock = () => vi.mocked(global.fetch)

describe('renderKineticReel', () => {
  const frameUrls = [1, 2, 3, 4].map((i) => `https://destinypal.com/api/social/card?s=beat&i=${i}`)
  const seconds = [2.5, 2.5, 2.5, 2.5]

  beforeEach(() => {
    blockRealSpawn()
    putMock.mockReset()
    fetchMock().mockReset()
    putMock.mockImplementation(async (path: string) => ({ url: `https://blob.test/${path}` }))
  })

  it('Blob 토큰이 없으면 아무것도 안 하고 null (SOCIAL_VIDEO 와 무관)', async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN
    process.env.SOCIAL_VIDEO = 'on'
    const url = await renderKineticReel({ frameUrls, seconds, date: '2026-12-09', draftId: 'd1' })
    expect(url).toBeNull()
    expect(fetchMock()).not.toHaveBeenCalled()
  })

  it('프레임/초 개수가 다르면 null — 네트워크·ffmpeg 호출 없음', async () => {
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    const url = await renderKineticReel({
      frameUrls,
      seconds: [2, 2],
      date: '2026-12-09',
      draftId: 'd1',
    })
    expect(url).toBeNull()
    expect(fetchMock()).not.toHaveBeenCalled()
    expect(spawnMock).not.toHaveBeenCalled()
  })

  it('프레임 받기 → ffmpeg → Blob(초안 단위 kinetic 경로) → 공개 URL', async () => {
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    delete process.env.SOCIAL_VIDEO
    fetchMock().mockImplementation(async () => new Response(pngHeader(1080, 1920)))
    fakeFfmpeg(0)
    const url = await renderKineticReel({
      frameUrls,
      seconds,
      date: '2026-12-09',
      draftId: 'abc-123',
    })
    expect(url).toBe('https://blob.test/social/reel/2026-12-09-abc-123-kinetic.mp4')
    expect(fetchMock()).toHaveBeenCalledTimes(4)
    expect(fetchMock().mock.calls.map((c) => c[0])).toEqual(frameUrls)
    expect(spawnMock).toHaveBeenCalledTimes(1)
    // 번들 ffmpeg 경로로, 자기 프로세스 그룹(detached)에서 — 타임아웃이 그룹째 죽인다.
    expect(spawnMock.mock.calls[0][0]).toMatch(/ffmpeg/)
    expect(spawnMock.mock.calls[0][2]).toMatchObject({ detached: true })
    const ffArgs = spawnMock.mock.calls[0][1] as string[]
    expect(ffArgs.filter((a) => a === '-i')).toHaveLength(4)
    expect(ffArgs[ffArgs.indexOf('-frames:v') + 1]).toBe('300')
    expect(putMock).toHaveBeenCalledWith(
      'social/reel/2026-12-09-abc-123-kinetic.mp4',
      expect.anything(),
      expect.objectContaining({ contentType: 'video/mp4', addRandomSuffix: false })
    )
  })

  it('9:16 이 아닌 프레임(예: 구버전 기본 카드)이면 렌더하지 않고 null', async () => {
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    fetchMock().mockImplementation(async () => new Response(pngHeader(1080, 1350)))
    fakeFfmpeg(0)
    const url = await renderKineticReel({ frameUrls, seconds, date: '2026-12-09', draftId: 'd1' })
    expect(url).toBeNull()
    expect(spawnMock).not.toHaveBeenCalled()
    expect(putMock).not.toHaveBeenCalled()
  })

  it('프레임 fetch 실패 · ffmpeg 실패는 null (호출부가 Ken Burns 로 폴백)', async () => {
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    fetchMock().mockImplementation(async () => new Response('nope', { status: 500 }))
    expect(
      await renderKineticReel({ frameUrls, seconds, date: '2026-12-09', draftId: 'd1' })
    ).toBeNull()

    fetchMock().mockImplementation(async () => new Response(pngHeader(1080, 1920)))
    fakeFfmpeg(1)
    expect(
      await renderKineticReel({ frameUrls, seconds, date: '2026-12-09', draftId: 'd1' })
    ).toBeNull()
    expect(putMock).not.toHaveBeenCalled()
  })
})

describe('renderCardReel force / draftId', () => {
  const base = {
    cardImageUrl: 'https://destinypal.com/api/social/card?v=saju',
    date: '2026-12-09',
    category: 'saju' as const,
    locale: 'en' as const,
  }

  beforeEach(() => {
    blockRealSpawn()
    putMock.mockReset()
    fetchMock().mockReset()
    putMock.mockImplementation(async (path: string) => ({ url: `https://blob.test/${path}` }))
  })

  it('기본 동작 불변 — SOCIAL_VIDEO 없으면 null, 네트워크 호출 없음', async () => {
    delete process.env.SOCIAL_VIDEO
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    expect(await renderCardReel(base)).toBeNull()
    expect(fetchMock()).not.toHaveBeenCalled()
  })

  it('force 는 SOCIAL_VIDEO 게이트만 우회 — Blob 토큰은 여전히 필수', async () => {
    delete process.env.SOCIAL_VIDEO
    delete process.env.BLOB_READ_WRITE_TOKEN
    expect(await renderCardReel({ ...base, force: true })).toBeNull()
    expect(fetchMock()).not.toHaveBeenCalled()
  })

  it('force + draftId ⇒ 렌더하고 초안 단위 kenburns 경로로 저장', async () => {
    delete process.env.SOCIAL_VIDEO
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    fetchMock().mockImplementation(async () => new Response(pngHeader(1080, 1350)))
    fakeFfmpeg(0)
    const url = await renderCardReel({ ...base, force: true, draftId: 'draft-9' })
    expect(url).toBe('https://blob.test/social/reel/2026-12-09-draft-9-kenburns.mp4')
    expect(fetchMock()).toHaveBeenCalledWith(base.cardImageUrl)
  })

  it('draftId 없으면 기존 카테고리 경로 그대로', async () => {
    process.env.SOCIAL_VIDEO = 'on'
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    fetchMock().mockImplementation(async () => new Response(pngHeader(1080, 1350)))
    fakeFfmpeg(0)
    const url = await renderCardReel(base)
    expect(url).toBe('https://blob.test/social/reel/2026-12-09-saju-en.mp4')
  })
})
