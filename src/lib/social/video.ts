// src/lib/social/video.ts
//
// 카드 이미지(1080×1350 PNG) → 릴스/Shorts 규격(1080×1920) 슬로우줌 MP4.
// 인스타 알고리즘이 정적 이미지 대비 릴스에 노출을 몰아주므로, 같은 카드를
// 8초 Ken Burns 영상으로 감싸 REELS 로 발행한다(+ TikTok/Shorts 수동 업로드
// 재료). 렌더는 ffmpeg(@ffmpeg-installer — postinstall 다운로드 없는 npm
// 바이너리), 저장은 Vercel Blob(aiImage 와 동일 패턴).
//
// SOCIAL_VIDEO=on + BLOB_READ_WRITE_TOKEN 있을 때만 동작 — 미설정이면 전부
// null 을 돌려 기존 이미지 발행 경로가 그대로 유지된다(graceful degrade).
// 예외: 키네틱 텍스트 릴스(renderKineticReel)와 그 실패 폴백(renderCardReel
// force)은 Blob 토큰만 본다 — 켜고 끄기는 visuals.ts 의 SOCIAL_KINETIC_REELS.
// 렌더 본체(renderCardReelMp4·renderKineticReelMp4)는 업로드 없이 MP4 바이트를 돌려준다 —
// 숏폼 키트 어드민 렌더(shortVideoKit.ts)가 틱톡·쇼츠 수동 업로드용으로 같은 경로를 쓴다.

import { spawn, type ChildProcess } from 'child_process'
import { mkdtemp, readFile, writeFile, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { put } from '@vercel/blob'
import { logger } from '@/lib/logger'
import type { SocialCategory } from './types'

/** 영상 파이프라인 활성 여부 — 명시 opt-in(SOCIAL_VIDEO=on) + Blob 토큰. */
export function isVideoConfigured(): boolean {
  const toggle = (process.env.SOCIAL_VIDEO || '').trim().toLowerCase()
  const on = toggle === 'on' || toggle === 'true' || toggle === '1'
  return on && (process.env.BLOB_READ_WRITE_TOKEN || '').trim() !== ''
}

/** Blob 업로드 가능 여부 — 키네틱 릴스·강제 폴백은 SOCIAL_VIDEO 없이 이것만 본다. */
function blobConfigured(): boolean {
  return (process.env.BLOB_READ_WRITE_TOKEN || '').trim() !== ''
}

/** Blob 경로 조각 — 영숫자·하이픈만(초안 id 는 UUID 라 원래 안전, 방어적으로). */
function safePathPart(s: string): string {
  return s.replace(/[^A-Za-z0-9-]/g, '').slice(0, 64) || 'draft'
}

// 8초 × 24fps. zoompan 은 입력 1프레임당 d 프레임을 생성한다.
const FPS = 24
const DURATION_SEC = 8
const FRAMES = FPS * DURATION_SEC

/**
 * ffmpeg 인자 조립 — 순수 함수(테스트 대상). 파이프라인:
 *  1) 카드(1080×1350)를 2160×2700 으로 업스케일 — zoompan 서브픽셀 지터 방지
 *  2) zoompan: 8초 동안 1.0→~1.09 배 슬로우줌(가운데 고정)
 *  3) 1080×1920(9:16) 다크 패딩 — 릴스/Shorts 풀스크린 규격
 *  4) H.264 yuv420p + faststart — Meta/YouTube 호환 인코딩
 */
export function buildReelArgs(inPng: string, outMp4: string): string[] {
  const filter = [
    'scale=2160:2700:flags=lanczos',
    `zoompan=z='min(1.0+0.0005*on,1.10)':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=${FRAMES}:s=1080x1350:fps=${FPS}`,
    'pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x0d0b14',
    'format=yuv420p',
  ].join(',')
  return [
    '-y',
    '-loop',
    '1',
    '-i',
    inPng,
    '-filter_complex',
    filter,
    '-frames:v',
    String(FRAMES),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-movflags',
    '+faststart',
    outMp4,
  ]
}

function ffmpegBinary(): string {
  // 서버 번들 외부화(serverExternalPackages — next.config)된 패키지를 런타임
  // require — 실행 시점에만 로드돼 렌더 안 쓰는 경로의 콜드스타트에 무영향.
  return (require('@ffmpeg-installer/ffmpeg') as { path: string }).path
}

// 살아 있는 ffmpeg 프로세스 그룹(리더 pid). ffmpeg 는 깨진 입력(-loop 1 + 잘못된 PNG)에서
// 끝나지 않고 CPU 100%·메모리를 계속 먹는다 — 타임아웃 전에 부모가 끝나면(테스트 워커 종료,
// 인스턴스 종료) 고아로 몇 시간씩 남는다. 그래서 (1) 자기 그룹으로 띄워 그룹째 죽이고
// (2) 부모 프로세스가 끝날 때 남은 그룹을 전부 죽인다.
const liveFfmpegGroups = new Set<number>()
let exitHookInstalled = false

/** 그룹 전체 SIGKILL(detached 라 ffmpeg 가 그룹 리더). 그룹 kill 이 안 되면 그 프로세스만. */
function killProcessTree(proc: ChildProcess): void {
  const pid = proc.pid
  if (pid) {
    try {
      process.kill(-pid, 'SIGKILL')
      return
    } catch {
      /* 그룹이 이미 없음 — 아래 단일 kill 로 */
    }
  }
  try {
    proc.kill('SIGKILL')
  } catch {
    /* 이미 종료 */
  }
}

/** 아직 살아 있는 ffmpeg 그룹을 전부 SIGKILL — 부모 exit 훅·테스트 정리용. 죽인 그룹 수. */
export function killLiveFfmpeg(): number {
  let n = 0
  for (const pid of liveFfmpegGroups) {
    try {
      process.kill(-pid, 'SIGKILL')
      n += 1
    } catch {
      /* 이미 종료 */
    }
  }
  liveFfmpegGroups.clear()
  return n
}

function installExitHook(): void {
  if (exitHookInstalled) return
  exitHookInstalled = true
  process.once('exit', () => {
    killLiveFfmpeg()
  })
}

/**
 * ffmpeg 실행 — timeoutMs 가 지나면 프로세스 그룹째 SIGKILL 하고 reject. `bin` 은 테스트가
 * ffmpeg 대신 무해한 바이너리(/bin/sh)로 그룹 kill 을 검증할 때만 넘긴다.
 */
export function runFfmpeg(
  args: string[],
  timeoutMs: number,
  bin: string = ffmpegBinary()
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false
    let stderr = ''
    // detached: 새 프로세스 그룹(세션) 리더 — 타임아웃·exit 훅이 -pid 로 그룹 전체를 죽인다.
    const proc = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'], detached: true })
    const pid = proc.pid
    if (pid) {
      liveFfmpegGroups.add(pid)
      installExitHook()
    }
    const timer = setTimeout(() => {
      killProcessTree(proc)
      settle(new Error(`ffmpeg timeout after ${timeoutMs}ms`))
    }, timeoutMs)
    function settle(err: Error | null): void {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (pid) liveFfmpegGroups.delete(pid)
      if (err) reject(err)
      else resolve()
    }
    proc.stderr?.on('data', (d: Buffer) => {
      // 마지막 에러 라인만 보존(로그 폭주 방지).
      stderr = `${stderr}${d.toString()}`.slice(-2000)
    })
    proc.on('error', (err) => {
      killProcessTree(proc)
      settle(err)
    })
    proc.on('close', (code, signal) => {
      if (code === 0) settle(null)
      else settle(new Error(`ffmpeg exit ${code ?? signal}: ${stderr.slice(-500)}`))
    })
  })
}

/** 프레임·카드 이미지 받기 상한 — 호출부 예산이 더 작으면 그 값. */
const CARD_FETCH_TIMEOUT_MS = 30_000
/** 받기 뒤 남은 예산이 이보다 적으면 ffmpeg 를 띄우지 않는다. */
const MIN_FFMPEG_MS = 5_000

/**
 * 카드 이미지 URL → Ken Burns 릴스 MP4 바이트(업로드 없음). 게이트 없음 — 호출부가 정한다
 * (renderCardReel 은 SOCIAL_VIDEO/Blob, 숏폼 키트 어드민 렌더는 어드민 가드).
 * 실패는 전부 null(로그만).
 */
export async function renderCardReelMp4(params: {
  cardImageUrl: string
  category: SocialCategory
  /** 렌더 제한(ms) — 호출부 예산 안에서. */
  timeoutMs?: number
}): Promise<Buffer | null> {
  const { cardImageUrl, category, timeoutMs = 90_000 } = params
  // timeoutMs 는 카드 받기 + ffmpeg 전체 예산 — 받기가 늘어지면 그만큼 ffmpeg 몫이 준다(키네틱과 같은
  // 규칙). 받기에 신호가 없으면 멈춘 응답이 호출부 예산·렌더 락을 플랫폼 maxDuration 까지 붙잡는다.
  const started = Date.now()
  let dir: string | null = null
  try {
    const res = await fetch(cardImageUrl, {
      signal: AbortSignal.timeout(Math.min(CARD_FETCH_TIMEOUT_MS, timeoutMs)),
    })
    if (!res.ok) {
      logger.warn('[social/video] card image fetch failed', { category, status: res.status })
      return null
    }
    const png = Buffer.from(await res.arrayBuffer())

    dir = await mkdtemp(join(tmpdir(), 'social-reel-'))
    const inPng = join(dir, 'card.png')
    const outMp4 = join(dir, 'reel.mp4')
    await writeFile(inPng, png)

    const remaining = timeoutMs - (Date.now() - started)
    if (remaining < MIN_FFMPEG_MS) throw new Error('no time left for ffmpeg')
    await runFfmpeg(buildReelArgs(inPng, outMp4), remaining)
    return await readFile(outMp4)
  } catch (error) {
    logger.warn('[social/video] card reel render failed', {
      category,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * 카드 이미지 URL → 릴스 MP4 렌더 → Blob 업로드 → 공개 URL.
 * 실패는 전부 null(로그만) — 호출부는 이미지 발행으로 폴백한다.
 */
export async function renderCardReel(params: {
  cardImageUrl: string
  date: string
  category: SocialCategory
  locale: 'ko' | 'en'
  /** 렌더 제한(ms) — 크론 maxDuration 예산 안에서 호출부가 정한다. */
  timeoutMs?: number
  /**
   * true = SOCIAL_VIDEO 게이트 우회(키네틱 릴스 실패 시 폴백 전용). Blob 토큰은
   * 여전히 필수. 기본(false) 동작은 그대로.
   */
  force?: boolean
  /**
   * 있으면 Blob 경로를 초안 단위로(`{date}-{draftId}-kenburns.mp4`) — 같은 카테고리
   * 초안이 하루 2건(각도 A/B)이라 카테고리 경로면 서로 덮어쓴다. 없으면 기존 경로.
   */
  draftId?: string
}): Promise<string | null> {
  if (params.force ? !blobConfigured() : !isVideoConfigured()) return null
  const { cardImageUrl, date, category, locale, timeoutMs = 90_000 } = params
  const blobPath = params.draftId
    ? `social/reel/${date}-${safePathPart(params.draftId)}-kenburns.mp4`
    : `social/reel/${date}-${category}-${locale}.mp4`

  const mp4 = await renderCardReelMp4({ cardImageUrl, category, timeoutMs })
  if (!mp4) {
    logger.warn('[social/video] render failed — falling back to image publish', { category })
    return null
  }
  try {
    const blob = await put(blobPath, mp4, {
      access: 'public',
      contentType: 'video/mp4',
      addRandomSuffix: false,
      allowOverwrite: true,
    })
    logger.info('[social/video] reel rendered', { category, bytes: mp4.length, url: blob.url })
    return blob.url
  } catch (error) {
    logger.warn('[social/video] reel upload failed — falling back to image publish', {
      category,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

/* ===================== 키네틱 텍스트 릴스 ===================== */
//
// 비트(한 화면 문구) 프레임 4~6장(카드 라우트 s=beat, 1080×1920 PNG) → 비트마다
// 슬로우줌(1.0→1.06) → 바탕을 거치는 짧은 페이드(앞 비트 0.15초 아웃 → 다음 비트 0.15초 인)로
// 이어 붙인 8~12초 MP4(30fps, 무음). 문구는 Claude 가 쓰고(visuals.ts 검증), 그림·움직임은 전부 우리 코드.
//
// 예전엔 0.4초 크로스페이드였다 — 그 동안 앞·뒤 헤드라인이 겹쳐 둘 다 못 읽었다(무음 영상이라 글이
// 유일한 채널). 이제 비트는 겹치지 않는다: 비트 k 는 앞 비트들의 seconds 합에서 시작해 자기 seconds 만큼
// 화면을 차지하고, 경계에서만 바탕(다크 단색)으로 잠깐 내려갔다 올라온다.
// 페이드는 xfade 필터 대신 "알파 페이드 + overlay" — 번들된 @ffmpeg-installer 바이너리(4.1, 2018)엔
// xfade(4.3+)가 없다.

const KINETIC_FPS = 30
/** 비트 경계 페이드(아웃·인 각각) — 두 헤드라인이 같은 화면에 겹치지 않는다. */
const KINETIC_FADE_SEC = 0.15
const KINETIC_ZOOM = 0.06
const KINETIC_W = 1080
const KINETIC_H = 1920
const KINETIC_MAX_FRAMES = 10

/** 비트별 클립 프레임 수 — 겹침 없음(총 길이 = Σseconds). */
function kineticClipFrames(seconds: number[]): number[] {
  return seconds.map((s) => Math.max(1, Math.round(s * KINETIC_FPS)))
}

/**
 * 키네틱 릴스 ffmpeg 인자 — 순수 함수(테스트 대상). 파이프라인:
 *  0) 바탕: 1080×1920 다크 단색(총 길이)
 *  1) 프레임 i: 2160×3840 업스케일(줌 지터 방지) → zoompan 1.0→1.06, d=클립 프레임, 30fps
 *     → (i>0) 알파 페이드인 0.15초 · (마지막 외) 끝 0.15초 알파 페이드아웃
 *     → 시작 시각 = 앞 클립 길이의 합(겹침 없음)
 *  2) 바탕 위에 순서대로 overlay(eof_action=pass) — 클립이 끝나면 바탕이 비친다
 *  3) H.264 yuv420p + faststart, 오디오 없음, 총 프레임 고정
 * 총 길이 = Σseconds (각 비트가 seconds 만큼 화면을 차지, 앞뒤 헤드라인이 겹치는 프레임 없음).
 */
export function buildKineticReelArgs(
  frames: string[],
  seconds: number[],
  outMp4: string
): string[] {
  const n = Math.min(frames.length, seconds.length)
  const clip = kineticClipFrames(seconds.slice(0, n))
  const totalFrames = clip.reduce((a, b) => a + b, 0)
  const totalSec = totalFrames / KINETIC_FPS

  const parts: string[] = [
    `color=c=0x0d0b14:s=${KINETIC_W}x${KINETIC_H}:r=${KINETIC_FPS}:d=${totalSec.toFixed(3)}[base]`,
  ]
  let cumFrames = 0
  for (let i = 0; i < n; i++) {
    const start = cumFrames / KINETIC_FPS
    cumFrames += clip[i]
    const fades: string[] = []
    if (i > 0) fades.push(`fade=t=in:st=0:d=${KINETIC_FADE_SEC}:alpha=1`)
    if (i < n - 1) {
      // 마지막 프레임((d−1)/fps)에서 알파 0 — 다음 비트의 첫 프레임(알파 0)과 바탕에서 만난다.
      const outSt = Math.max(0, (clip[i] - 1) / KINETIC_FPS - KINETIC_FADE_SEC)
      fades.push(`fade=t=out:st=${outSt.toFixed(3)}:d=${KINETIC_FADE_SEC}:alpha=1`)
    }
    parts.push(
      [
        `[${i}:v]scale=${KINETIC_W * 2}:${KINETIC_H * 2}:flags=lanczos`,
        `zoompan=z='1+${KINETIC_ZOOM}*on/${clip[i]}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=${clip[i]}:s=${KINETIC_W}x${KINETIC_H}:fps=${KINETIC_FPS}`,
        'setsar=1',
        'format=yuva420p',
        ...fades,
        `setpts=PTS-STARTPTS+${start.toFixed(3)}/TB[c${i}]`,
      ].join(',')
    )
  }
  let prev = 'base'
  for (let i = 0; i < n; i++) {
    parts.push(`[${prev}][c${i}]overlay=eof_action=pass[o${i}]`)
    prev = `o${i}`
  }
  parts.push(`[${prev}]format=yuv420p[vout]`)

  const args = ['-y']
  for (let i = 0; i < n; i++) args.push('-i', frames[i])
  args.push(
    '-filter_complex',
    parts.join(';'),
    '-map',
    '[vout]',
    '-r',
    String(KINETIC_FPS),
    '-frames:v',
    String(totalFrames),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-an',
    outMp4
  )
  return args
}

/** PNG 헤더(IHDR)의 가로·세로 — PNG 가 아니면 null. */
function pngSize(buf: Buffer): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (buf.length < 24 || sig.some((b, i) => buf[i] !== b)) return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** 키네틱 릴스 입력이 렌더 가능한가 — 비트 1~10개, 프레임 수 = 초 수, 초는 (0, 10]. */
export function kineticInputOk(frameUrls: readonly string[], seconds: readonly number[]): boolean {
  return (
    frameUrls.length > 0 &&
    frameUrls.length <= KINETIC_MAX_FRAMES &&
    frameUrls.length === seconds.length &&
    !seconds.some((s) => !Number.isFinite(s) || s <= 0 || s > 10)
  )
}

/**
 * 비트 프레임 URL(절대) + 비트별 초 → 키네틱 릴스 MP4 바이트(업로드 없음). 게이트 없음 —
 * 호출부가 정한다(renderKineticReel 은 Blob 토큰, 숏폼 키트 어드민 렌더는 어드민 가드).
 * 실패는 전부 null(로그만).
 */
export async function renderKineticReelMp4(p: {
  frameUrls: string[]
  seconds: number[]
  /** 로그용 식별자. */
  draftId: string
  timeoutMs?: number
}): Promise<Buffer | null> {
  const { frameUrls, seconds, draftId, timeoutMs = 120_000 } = p
  if (!kineticInputOk(frameUrls, seconds)) {
    logger.warn('[social/video] kinetic reel input rejected', {
      draftId,
      frames: frameUrls.length,
      seconds: seconds.length,
    })
    return null
  }

  const started = Date.now()
  let dir: string | null = null
  try {
    const pngs = await Promise.all(
      frameUrls.map(async (url, i) => {
        const res = await fetch(url, { signal: AbortSignal.timeout(CARD_FETCH_TIMEOUT_MS) })
        if (!res.ok) throw new Error(`frame ${i + 1} fetch ${res.status}`)
        const buf = Buffer.from(await res.arrayBuffer())
        const size = pngSize(buf)
        // 9:16 프레임이 아니면(예: 구버전 카드 라우트가 기본 카드를 돌려줌) 늘어진 영상 대신 실패.
        if (!size || size.width !== KINETIC_W || size.height !== KINETIC_H) {
          throw new Error(`frame ${i + 1} is not a ${KINETIC_W}x${KINETIC_H} png`)
        }
        return buf
      })
    )

    dir = await mkdtemp(join(tmpdir(), 'social-kinetic-'))
    const inputs: string[] = []
    for (let i = 0; i < pngs.length; i++) {
      const file = join(dir, `beat${i}.png`)
      await writeFile(file, pngs[i])
      inputs.push(file)
    }
    const outMp4 = join(dir, 'reel.mp4')
    const remaining = timeoutMs - (Date.now() - started)
    if (remaining < MIN_FFMPEG_MS) throw new Error('no time left for ffmpeg')
    await runFfmpeg(buildKineticReelArgs(inputs, seconds, outMp4), remaining)

    const mp4 = await readFile(outMp4)
    logger.info('[social/video] kinetic reel rendered', {
      draftId,
      beats: frameUrls.length,
      bytes: mp4.length,
      ms: Date.now() - started,
    })
    return mp4
  } catch (error) {
    logger.warn('[social/video] kinetic render failed', {
      draftId,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * 비트 프레임 URL(절대) + 비트별 초 → 키네틱 릴스 MP4 → Blob
 * (`social/reel/{date}-{draftId}-kinetic.mp4`) → 공개 URL. Blob 토큰만 필요하다
 * (SOCIAL_VIDEO 게이트 없음 — 켜고 끄기는 visuals.ts 의 SOCIAL_KINETIC_REELS).
 * 실패는 전부 null(로그만) — 호출부가 Ken Burns 릴스로 폴백한다.
 */
export async function renderKineticReel(p: {
  frameUrls: string[]
  seconds: number[]
  date: string
  draftId: string
  timeoutMs?: number
}): Promise<string | null> {
  if (!blobConfigured()) return null
  const { frameUrls, seconds, date, draftId, timeoutMs = 120_000 } = p
  const mp4 = await renderKineticReelMp4({ frameUrls, seconds, draftId, timeoutMs })
  if (!mp4) return null
  try {
    const blob = await put(`social/reel/${date}-${safePathPart(draftId)}-kinetic.mp4`, mp4, {
      access: 'public',
      contentType: 'video/mp4',
      addRandomSuffix: false,
      allowOverwrite: true,
    })
    return blob.url
  } catch (error) {
    logger.warn('[social/video] kinetic upload failed', {
      draftId,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}
