// The sending page: one file that asks the prepared questions from the owner's own browser, for a run whose requests do
// not depend on earlier answers. Nothing is installed, and the key does not come near this computer.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { HIGHEST_PRICING, pricingFor } from '../../src/lib/config/llm-policy'
import { escape, letterOf } from './blind'

export interface Call {
  /** "<version> <situation>.t<turn>" */
  id: string
  version: string
  talk: string
  who: string
  say: string
  body: string
  beta?: string
  /** The most this call can cost. */
  worst: number
}
/** What the page saves. */
export interface Answer {
  status?: number
  text: string
  blocks?: string[]
  retries?: number
  complete: boolean
  error?: string
  model?: string
  usage?: Record<string, unknown>
  stop?: string
  firstMs?: number
  totalMs?: number
  usd?: number
  /** Broken answers to the same question from before. */
  earlier?: Answer[]
}
export interface AnswerFile {
  commit: string
  maxUsd: number
  answers: Record<string, Answer>
}

export function sendingPage(o: {
  calls: Call[]
  versions: string[]
  seed: string
  maxUsd: number
  /** Estimated input tokens of all calls. */
  guess: number
  commit: string
}): string {
  const calls = o.calls.map((c, no) => ({ ...c, no }))
  const model = (JSON.parse(calls[0].body) as { model: string }).model
  const hash = createHash('sha256').update(JSON.stringify(calls)).digest('hex').slice(0, 12)
  const job = {
    calls: calls.map(({ id, no, body, beta, worst, talk, version }) => {
      const name = `${talk} 답 ${letterOf(talk, version, o.versions, o.seed)}`
      return { id, no, name, body, beta, worst }
    }),
    maxUsd: o.maxUsd,
    guess: o.guess,
    commit: o.commit,
    prices: { [model]: pricingFor(model), other: HIGHEST_PRICING },
    store: `counselor-eval-${hash}`,
  }
  const talks = [...new Set(calls.map((c) => c.talk))].map((talk) => {
    const mine = calls.filter((c) => c.talk === talk)
    const answers = mine
      .map((c) => ({ no: c.no, letter: letterOf(talk, c.version, o.versions, o.seed) }))
      .sort((a, b) => a.letter.localeCompare(b.letter))
      .map((a) => `<details><summary>답 ${a.letter}</summary><pre id="a-${a.no}"></pre></details>`)
    return `<section><p>${escape(mine[0].who)}</p><blockquote>${escape(mine[0].say)}</blockquote>${answers.join('')}</section>`
  })
  const script = readFileSync(path.join(__dirname, 'sending.client.mjs'), 'utf8')
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src https://api.anthropic.com">
<title>상담 답 받기</title>
<style>
body{font:17px/1.7 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:16px;color:#222}
input{font:inherit;width:100%;box-sizing:border-box;min-height:48px;padding:0 12px}
button{font:inherit;min-height:48px;padding:0 18px;margin:12px 8px 0 0}
pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:12px;background:#fff}
blockquote{margin:8px 0;padding:8px 12px;background:#f3f0e8;white-space:pre-wrap}
summary{min-height:44px;display:flex;align-items:center;cursor:pointer}
section{border-top:1px solid #999;padding:12px 0}
#say{min-height:3.4em}
</style></head><body>
<h1>상담 답 받기</h1>
<p>질문 ${talks.length}개를 버전 ${o.versions.length}개로 물어서 답 ${calls.length}개를 받아요. 돈은 $${o.maxUsd}를 넘지 않아요. 넘을 것 같으면 그 전에 멈춰요.</p>
<label for="key">API 키</label>
<input id="key" type="password" autocomplete="off" spellcheck="false">
<p>키는 이 칸에만 있어요. 저장하지 않고, 결과 파일에도 들어가지 않아요. 보내는 곳은 Anthropic 한 곳뿐이에요.</p>
<button type="button" id="check">1. 무료로 확인하기</button><button type="button" id="start" disabled>2. 답 받기 (돈이 들어요)</button><button type="button" id="save" disabled>3. 결과 저장하기</button>
<p id="say" role="status"></p>
<p id="done"></p>
<h2>질문과 답</h2>
<p>가, 나, 다의 차례는 질문마다 섞여 있어요. 어느 버전인지는 다 읽은 뒤에 알려 드려요.</p>
${talks.join('\n')}
<script type="application/json" id="job">${JSON.stringify(job).replace(/</g, '\\u003c')}</script>
<script type="module">
${script}</script>
</body></html>
`
}
