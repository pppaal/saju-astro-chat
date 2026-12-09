/**
 * runFfmpeg 프로세스 수명 — 실제 프로세스를 띄우되 ffmpeg 가 아니라 /bin/sh + sleep 이다
 * (무해, 테스트마다 수 초 안에 정리). 검증: 타임아웃 SIGKILL 이 프로세스 *그룹* 을 죽인다
 * (자식까지), 부모 exit 훅이 쓰는 killLiveFfmpeg 가 살아 있는 그룹을 죽인다.
 *
 * 렌더 경로 테스트(video.test.ts)는 spawn 을 모킹한다 — 실제 ffmpeg 는 어떤 테스트도 띄우지
 * 않는다. 예전엔 진짜 ffmpeg 가 33바이트 가짜 PNG 를 받아 끝나지 않고 고아로 남았다.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { killLiveFfmpeg, runFfmpeg } from '@/lib/social/video'

const posix = process.platform !== 'win32' && existsSync('/bin/sh')

/** 살아 있나 — 좀비(Z)는 죽은 것으로 본다(/proc 이 있으면 상태까지 본다). */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
    const state = stat.slice(stat.lastIndexOf(')') + 2)[0]
    return state !== 'Z' && state !== 'X'
  } catch {
    return true
  }
}

async function waitFor(cond: () => boolean, ms = 3000): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (cond()) return true
    await new Promise((r) => setTimeout(r, 25))
  }
  return cond()
}

const started: number[] = []
const dirs: string[] = []

afterEach(() => {
  // 단언이 실패해도 아무것도 남기지 않는다.
  killLiveFfmpeg()
  for (const pid of started.splice(0)) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      /* 이미 종료 */
    }
  }
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

/** sh 가 백그라운드 sleep(자식)을 띄우고 둘의 pid 를 파일에 쓴 뒤 기다린다. */
function shWithChild(): { args: string[]; pids: () => number[] } {
  const dir = mkdtempSync(join(tmpdir(), 'runffmpeg-'))
  dirs.push(dir)
  const file = join(dir, 'pids')
  return {
    args: ['-c', `sleep 30 & echo $$ $! > '${file}.tmp' && mv '${file}.tmp' '${file}'; wait`],
    pids: () => {
      if (!existsSync(file)) return []
      const pids = readFileSync(file, 'utf8').trim().split(/\s+/).map(Number)
      started.push(...pids)
      return pids
    },
  }
}

describe.runIf(posix)('runFfmpeg — process lifetime', () => {
  it('exit 0 resolves; non-zero exit rejects with the code; nothing stays registered', async () => {
    await expect(runFfmpeg(['-c', 'exit 0'], 10_000, '/bin/sh')).resolves.toBeUndefined()
    await expect(runFfmpeg(['-c', 'echo boom >&2; exit 3'], 10_000, '/bin/sh')).rejects.toThrow(
      /exit 3: boom/
    )
    expect(killLiveFfmpeg()).toBe(0)
  })

  it('timeout SIGKILLs the whole process group — the child too, not just the leader', async () => {
    const sh = shWithChild()
    const run = runFfmpeg(sh.args, 1500, '/bin/sh')
    await expect(run).rejects.toThrow(/ffmpeg timeout after 1500ms/)
    const [leader, child] = sh.pids()
    expect(leader).toBeGreaterThan(0)
    expect(child).toBeGreaterThan(0)
    expect(await waitFor(() => !alive(leader))).toBe(true)
    // 예전 구현(proc.kill — 리더만)은 여기서 sleep 30 이 살아 있었다.
    expect(await waitFor(() => !alive(child))).toBe(true)
    expect(killLiveFfmpeg()).toBe(0)
  })

  it('killLiveFfmpeg (the parent-exit hook) kills a running group before its timeout', async () => {
    const sh = shWithChild()
    const run = runFfmpeg(sh.args, 60_000, '/bin/sh')
    const settled = run.then(
      () => 'resolved',
      (e: Error) => e.message
    )
    expect(await waitFor(() => sh.pids().length === 2)).toBe(true)
    const [leader, child] = sh.pids()
    expect(alive(leader) && alive(child)).toBe(true)

    expect(killLiveFfmpeg()).toBe(1)
    expect(await settled).toMatch(/exit SIGKILL/)
    expect(await waitFor(() => !alive(leader))).toBe(true)
    expect(await waitFor(() => !alive(child))).toBe(true)
  })
})
