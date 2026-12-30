/**
 * 상담 답의 흐름에 끼우는 문 — 글자들이 들어와 글자들이 나가는 ReadableStream 하나.
 *
 * 'count'  — 들어온 조각을 그대로 내보내고, 답이 끝나면 한 번 맞춰 보아 수만 센다.
 * 'repair' — 다 쓴 문장마다 맞춰 본 뒤 내보낸다. 어긋난 말이 있으면 그 문단이 끝날 때까지 기다려 한 번 더 보고,
 *            그 대목만 고쳐 쓴다. 고친 것도 틀리면 그 문장을 뺀다.
 *
 * 무엇이 잘못되어도(검사가 던짐 · 자료가 늦음 · 고쳐 쓰기 실패 · 시간 없음) 쓴 글이 그대로 나간다. 위쪽의 에러는 들고
 * 있던 글을 다 내보낸 뒤에 넘긴다 — 환불과 '도중에 끊긴 답'의 판단은 문이 없을 때와 같다.
 */
import type { Finding, FindingKind } from '@/lib/counselor/answerCheck'
import { finishedUpTo, FOLLOWUP_MARK, sentences } from '@/lib/counselor/answerCheck/text'

export type CheckText = (answer: string) => Finding[]

export interface RewriteJob {
  /** 같은 문단에서 이미 나간 앞부분. */
  before: string
  /** 고칠 대목 — 어긋난 문장부터 문단의 끝까지. */
  part: string
  wrong: ReadonlyArray<{ claim: string; data: string }>
}
/** 고친 대목. null = 고쳐 쓰지 못했다(실패 · 시간 초과). */
export type Rewrite = (job: RewriteJob, signal: AbortSignal) => Promise<string | null>

/** 로그에 남는 전부 — 수와 종류뿐이고 글은 없다. */
export interface AnswerTally {
  mode: 'count' | 'repair'
  /** 답 전체를 맞춰 봤나. */
  checked: boolean
  /** 쓴 글에서 찾은 어긋난 말. */
  found: Partial<Record<FindingKind, number>>
  /** 나간 글에 남은 수. */
  left: number
  calls: number
  rewritten: number
  dropped: number
  /** 어긋난 채 그대로 내보낸 대목. */
  kept: number
}

export interface GateOptions {
  mode: 'count' | 'repair'
  /** 자료가 준비되면 검사. null = 맞춰 볼 자료가 없다. */
  check: Promise<CheckText | null>
  rewrite?: Rewrite
  /** 이 시각(ms) 뒤로는 새로 고쳐 쓰지 않는다. */
  rewriteUntil?: number
  onDone?: (tally: AnswerTally) => void
}

/** 답 하나에서 고쳐 쓰는 횟수. */
export const MAX_REWRITES = 2
/** 답이 끝났는데 자료가 아직이면 이만큼만 기다린다. */
const LAST_WAIT_MS = 300

const count = (text: string, piece: string) => text.split(piece).length - 1
const hasWords = (text: string) => /[\p{L}\p{N}]/u.test(text)

/** 어긋난 말이 든 문장들을 뺀 글. 표는 한 줄이 한 문장이다. */
export function withoutSentences(text: string, wrong: readonly Finding[], base = 0): string {
  let out = ''
  let from = 0
  let left = false
  for (const s of sentences(text)) {
    const end = s.origin[s.origin.length - 1] + 1
    const bad = wrong.some((f) => f.at - base < end && f.end - base > s.origin[0])
    const lineStart = text.lastIndexOf('\n', s.origin[0]) + 1
    // 문장 앞의 목록 표시는 줄의 것이다 — 그 줄에 다른 문장이 남으면 함께 남는다.
    if (bad) out += s.start === 0 ? text.slice(lineStart, s.origin[0]) : ''
    else out += text.slice(s.start === 0 ? lineStart : from, end)
    left ||= !bad
    from = end
  }
  if (!left) return ''
  out += text.slice(from)
  return count(out, '**') % 2 ? out.replaceAll('**', '') : out
}

/** 답 하나를 끝까지 보는 검사 — 던지면 그 뒤로는 보지 않는다. */
function checker(check: Promise<CheckText | null>) {
  let ready: CheckText | null = null
  const loaded = check.then(
    (c) => {
      ready = c
    },
    () => undefined
  )
  return {
    /** null = 볼 수 없다. */
    run(text: string): Finding[] | null {
      if (!ready) return null
      try {
        return ready(text)
      } catch {
        ready = null
        return null
      }
    },
    async settle() {
      let timer: ReturnType<typeof setTimeout> | undefined
      const late = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LAST_WAIT_MS)
      })
      await Promise.race([loaded, late])
      clearTimeout(timer)
    },
  }
}

export function answerGate(
  source: ReadableStream<string>,
  { mode, check, rewrite, rewriteUntil, onDone }: GateOptions
): ReadableStream<string> {
  const reader = source.getReader()
  const checks = checker(check)
  const tally: AnswerTally = {
    mode,
    checked: false,
    found: {},
    left: 0,
    calls: 0,
    rewritten: 0,
    dropped: 0,
    kept: 0,
  }
  const add = (found: readonly Finding[]) => {
    for (const f of found) tally.found[f.kind] = (tally.found[f.kind] ?? 0) + 1
  }
  let sent = ''
  const finish = async () => {
    await checks.settle()
    const found = checks.run(sent)
    tally.checked = found !== null
    tally.left = found?.length ?? 0
    if (mode === 'count') add(found ?? [])
    try {
      onDone?.(tally)
    } catch {
      /* 세는 일이 답을 깨지 않게 */
    }
  }

  if (mode === 'count')
    return new ReadableStream<string>(
      {
        async pull(controller) {
          try {
            const { done, value } = await reader.read()
            if (!done) {
              sent += value
              controller.enqueue(value)
              return
            }
          } catch (err) {
            await finish()
            controller.error(err)
            return
          }
          await finish()
          controller.close()
        },
        cancel: (reason) => reader.cancel(reason),
      },
      { highWaterMark: 0 }
    )

  const stop = new AbortController()
  // 고쳐 쓰는 동안에도 위쪽은 계속 읽는다.
  const inbox: string[] = []
  let ended = false
  let failure: { error: unknown } | null = null
  let wake = () => {}
  const pump = async () => {
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        inbox.push(value)
        wake()
      }
    } catch (error) {
      failure = { error }
    }
    ended = true
    wake()
  }

  let held = ''
  /** 어긋난 문장을 찾아 그 문단이 끝나기를 기다리는 중. */
  let waiting = false
  /** 이어 묻기 줄에 들어섰다 — 답의 글이 아니다. */
  let tail = false
  const release = (length: number) => {
    const out = held.slice(0, length)
    held = held.slice(length)
    return out
  }
  /** 이미 나간 글 뒤에 piece 를 붙였을 때 piece 에서 찾은 것. */
  const fresh = (piece: string): Finding[] | null =>
    checks.run(sent + piece)?.filter((f) => f.end > sent.length) ?? null

  async function repaired(part: string, wrong: Finding[]): Promise<string> {
    add(wrong)
    const allowed = tally.calls < MAX_REWRITES && !(rewriteUntil && Date.now() > rewriteUntil)
    let text: string | null = null
    if (rewrite && allowed) {
      tally.calls++
      try {
        text = await rewrite(
          {
            before: sent.slice(sent.lastIndexOf('\n') + 1),
            part,
            wrong: wrong.map(({ claim, data }) => ({ claim, data })),
          },
          stop.signal
        )
      } catch {
        text = null
      }
    }
    if (text !== null) {
      if (text && fresh(`${text}\n`)?.length === 0) {
        tally.rewritten++
        return text
      }
      const rest = withoutSentences(part, wrong, sent.length)
      // 답의 첫 글을 비우지 않는다.
      if (rest || hasWords(sent)) {
        tally.dropped++
        return rest
      }
    }
    tally.kept++
    return part
  }

  /** 내보낼 글. null = 글이 더 와야 한다. ''는 내보낼 것 없이 나아갔다는 뜻이다. */
  async function step(): Promise<string | null> {
    held += inbox.splice(0).join('')
    if (!held) return null
    if (tail || failure) return release(held.length)
    const mark = held.indexOf(FOLLOWUP_MARK)
    const body = mark < 0 ? held : held.slice(0, mark)
    const last = ended || mark >= 0
    if (last && !body) {
      tail = true
      return release(held.length)
    }
    if (!waiting) {
      const cut = last ? body.length : finishedUpTo(body)
      if (!cut) return null
      const found = fresh(body.slice(0, cut))
      if (!found?.length) return release(cut)
      // 어긋난 문장 앞까지는 먼저 내보낸다.
      const at = Math.max(0, found[0].at - sent.length)
      const lineStart = body.lastIndexOf('\n', at) + 1
      const start = lineStart + finishedUpTo(body.slice(lineStart, at + 1))
      waiting = true
      if (start > 0) return release(start)
    }
    const newline = body.indexOf('\n')
    if (newline < 0 && !last) return null
    waiting = false
    const part = newline < 0 ? body : body.slice(0, newline)
    const line = newline < 0 ? '' : '\n'
    const wrong = fresh(`${part}\n`)
    // 문단을 다 읽으니 어긋난 말이 아니다.
    if (!wrong?.length) return release(part.length + line.length)
    const text = await repaired(part, wrong)
    held = held.slice(part.length + line.length)
    // 통째로 빠진 줄은 줄바꿈도 함께 빠진다.
    return text || !sent.endsWith('\n') ? `${text}${line}` : ''
  }

  let started = false
  return new ReadableStream<string>(
    {
      async pull(controller) {
        if (!started) {
          started = true
          void pump()
        }
        for (;;) {
          const out = await step()
          if (out) {
            sent += out
            controller.enqueue(out)
            return
          }
          if (out === null && ended && !inbox.length && !held) {
            await finish()
            if (failure) controller.error((failure as { error: unknown }).error)
            else controller.close()
            return
          }
          if (out === null && !inbox.length && !ended)
            await new Promise<void>((resolve) => {
              wake = resolve
            })
        }
      },
      cancel(reason) {
        stop.abort()
        return reader.cancel(reason)
      },
    },
    { highWaterMark: 0 }
  )
}
