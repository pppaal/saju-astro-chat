// The part of the sending page that runs in the owner's browser (page.ts puts it there as it is). It sends the prepared
// requests straight to the AI service and nowhere else, never past the limit, and keeps every answer unchanged. The key
// lives in the input field only: it is never stored and never part of the saved file.

const SERVICE = 'https://api.anthropic.com/v1/'
const count = (n) => (typeof n === 'number' && n > 0 ? n : 0)

/** Dollars of one call: every attempt at the price of its own model, an unknown model at the highest price. */
export function usdOf(usage, model, prices) {
  const attempts = usage.iterations?.length ? usage.iterations : [usage]
  return attempts.reduce((sum, u) => {
    const p = prices[u.model ?? model] ?? prices.other
    const kept = u.cache_creation
    const fiveMinutes = count(kept?.ephemeral_5m_input_tokens)
    const hour = kept ? count(kept.ephemeral_1h_input_tokens) : count(u.cache_creation_input_tokens)
    const usd =
      count(u.input_tokens) * p.input +
      count(u.output_tokens) * p.output +
      count(u.cache_read_input_tokens) * p.cacheRead +
      fiveMinutes * p.input * 1.25 +
      hour * p.cacheWrite1h
    return sum + usd / 1_000_000
  }, 0)
}

const headersOf = (key, beta) => ({
  'content-type': 'application/json',
  'x-api-key': key,
  'anthropic-version': '2023-06-01',
  'anthropic-dangerous-direct-browser-access': 'true',
  ...(beta ? { 'anthropic-beta': beta } : {}),
})
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const again = (status) => status === 429 || status >= 500

/** One question. What comes back is written down as it is, also when it is broken off or refused. */
export async function ask(call, key, prices, pause = wait) {
  const started = Date.now()
  const got = { text: '', blocks: [], retries: 0, complete: false }
  let res
  for (;;) {
    res = await fetch(`${SERVICE}messages`, {
      method: 'POST',
      headers: headersOf(key, call.beta),
      body: call.body,
    })
    got.status = res.status
    if (!again(res.status) || got.retries >= 2) break
    got.retries += 1
    await pause(Math.min(60, Number(res.headers.get('retry-after')) || 20) * 1000)
  }
  if (!res.ok) return { ...got, usd: 0, error: (await res.text()).slice(0, 500) }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  const note = (line) => {
    if (!line.startsWith('data: {')) return
    const e = JSON.parse(line.slice(6))
    if (e.type === 'message_start') {
      got.model = e.message.model
      got.usage = { ...e.message.usage }
    } else if (e.type === 'content_block_start') {
      got.blocks.push(e.content_block.type)
      got.text += e.content_block.text ?? ''
    } else if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
      got.firstMs ??= Date.now() - started
      got.text += e.delta.text
    } else if (e.type === 'message_delta') {
      got.usage = { ...got.usage, ...e.usage }
      got.stop = e.delta?.stop_reason ?? got.stop
    } else if (e.type === 'message_stop') got.complete = true
    else if (e.type === 'error') got.error = JSON.stringify(e.error).slice(0, 500)
  }
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const lines = (rest + decoder.decode(value, { stream: true })).split('\n')
      rest = lines.pop()
      lines.forEach(note)
    }
  } catch (err) {
    got.error = String(err)
  }
  got.totalMs = Date.now() - started
  if (got.complete) got.usd = usdOf(got.usage, got.model, prices)
  return got
}

/** Booked money: the real cost where it is known, the worst case where it is not (yet). */
export const spentUsd = (state) => state.book.reduce((sum, b) => sum + (b.usd ?? b.worst), 0)

/**
 * All questions that have no answer yet. The first one goes alone: it shows for little money whether the account takes
 * these requests at all. Before every call its worst case is booked, so the limit cannot be passed; near the limit a
 * call waits until the real costs of the others are known. Returns why it stopped early, if it did.
 */
export async function sendAll({ calls, state, maxUsd, send, save, lanes = 3 }) {
  const open = calls.filter((c) => !state.answers[c.id]?.complete)
  const running = new Set()
  let stop
  const next = async () => {
    const call = open.shift()
    if (!call) return false
    while (!stop && running.size && spentUsd(state) + call.worst > maxUsd)
      await Promise.race(running)
    if (stop) return false
    if (spentUsd(state) + call.worst > maxUsd) {
      stop = `한도 $${maxUsd}에 닿기 전에 멈췄어요. 지금까지 $${spentUsd(state).toFixed(2)}예요.`
      return false
    }
    const line = { id: call.id, worst: call.worst }
    state.book.push(line)
    save(state)
    const work = send(call)
      .catch((err) => ({ complete: false, text: '', error: String(err) }))
      .then((got) => {
        if (got.usd !== undefined) line.usd = got.usd
        // A broken answer is kept beside the one that replaces it.
        const { earlier = [], ...before } = state.answers[call.id] ?? {}
        const broken = 'text' in before ? [...earlier, before] : earlier
        state.answers[call.id] = broken.length ? { ...got, earlier: broken } : got
        running.delete(work)
        save(state)
        return got
      })
    running.add(work)
    const got = await work
    if (!got.complete)
      stop = `${call.name ?? call.id}: 답이 끝까지 오지 않았어요 (${got.status ?? '연결 끊김'}). 2번을 다시 누르면 못 받은 답만 이어서 받아요. ${got.error ?? ''}`
    return !stop
  }
  if (await next())
    await Promise.all(
      Array.from({ length: lanes }, async () => {
        while (await next());
      })
    )
  return stop
}

/** Free: does this account have the model, and how many tokens are the requests really. */
export async function freeCheck(calls, key) {
  const { model } = JSON.parse(calls[0].body)
  const read = async (path, init) => {
    const res = await fetch(SERVICE + path, { headers: headersOf(key), ...init })
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`)
    return res.json()
  }
  const found = await read(`models/${model}`)
  const tokens = {}
  for (const c of calls) {
    const { system, messages, output_config } = JSON.parse(c.body)
    const body = JSON.stringify({ model, system, messages, output_config })
    tokens[c.id] = (await read('messages/count_tokens', { method: 'POST', body })).input_tokens
  }
  return { model: found.id, capabilities: found.capabilities, tokens }
}

function boot(job) {
  const at = (id) => document.getElementById(id)
  const empty = { answers: {}, book: [] }
  let state = empty
  try {
    state = JSON.parse(localStorage.getItem(job.store)) ?? empty
  } catch {}
  const save = (s) => {
    try {
      localStorage.setItem(job.store, JSON.stringify(s))
    } catch {}
    show()
  }
  const show = () => {
    const done = job.calls.filter((c) => state.answers[c.id]?.complete).length
    at('done').textContent =
      `답 ${done} / ${job.calls.length} · 쓴 돈 $${spentUsd(state).toFixed(2)} (한도 $${job.maxUsd})`
    at('save').disabled = !Object.keys(state.answers).length
    for (const c of job.calls) {
      const a = state.answers[c.id]
      if (a) at(`a-${c.no}`).textContent = a.text || a.error || ''
    }
  }
  const key = () => at('key').value.trim()
  const busy = async (button, work) => {
    if (!key()) return void (at('say').textContent = '키를 먼저 넣어 주세요.')
    for (const b of [at('check'), at('start')]) b.disabled = true
    try {
      at('say').textContent = (await work()) ?? ''
    } catch (err) {
      at('say').textContent = `안 됐어요: ${err.message}`
    }
    at('check').disabled = false
    at('start').disabled = !state.check
  }
  at('check').onclick = () =>
    busy(at('check'), async () => {
      at('say').textContent = '확인하고 있어요. 돈은 들지 않아요.'
      state.check = await freeCheck(job.calls, key())
      save(state)
      const all = Object.values(state.check.tokens).reduce((a, b) => a + b, 0)
      return `이 계정에서 ${state.check.model}을 쓸 수 있어요. 보낼 글은 모두 ${all.toLocaleString()}토큰이에요 (어림은 ${job.guess.toLocaleString()}토큰).`
    })
  at('start').onclick = () =>
    busy(at('start'), async () => {
      at('say').textContent = '답을 받고 있어요. 이 화면을 닫지 말아 주세요.'
      const send = (call) => ask(call, key(), job.prices)
      const stop = await sendAll({ calls: job.calls, state, maxUsd: job.maxUsd, send, save })
      return stop ?? '다 받았어요. 위의 3번(결과 저장하기)을 눌러 파일을 보내 주세요.'
    })
  at('save').onclick = () => {
    const file = { commit: job.commit, maxUsd: job.maxUsd, ...state }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' })
    )
    a.download = 'answers.json'
    a.click()
  }
  at('start').disabled = !state.check
  show()
}

if (typeof document !== 'undefined' && document.getElementById('job'))
  boot(JSON.parse(document.getElementById('job').textContent))
