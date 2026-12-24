// src/lib/ops/cleanErrorReport.ts
//
// 오류 보고가 사이트 밖(Sentry)으로 나가기 직전에 개인정보를 지운다. beforeSend 가 부른다
// (src/instrumentation.ts 서버·엣지, src/instrumentation-client.ts 브라우저).
//
//   - 글자: 이메일, 긴 숫자(전화·카드·IP 등), 토큰, 공유 링크의 열쇠, 주소의 ? 뒤(쿼리), 생일로
//     보이는 날짜.
//   - 요청: 주소와 방식, 기기를 알려 주는 헤더만. 쿠키·본문·쿼리·나머지 헤더는 통째로 뺀다.
//   - 회원: 번호(id)만. 이메일·IP·이름은 뺀다.
//   - 남기는 것: 오류 종류, 코드 위치(스택), 어느 화면·주소였는지.
//
// 브라우저 번들에도 들어가므로 가벼운 logRedaction 말고는 아무것도 import 하지 않는다.

import type { Event as ReportEvent } from '@sentry/nextjs'
import { redactSecrets } from '@/lib/security/logRedaction'

/** 이보다 긴 글자는 자른다. */
const MAX_TEXT = 8000
/** 끊김 없이 이어진 긴 덩어리(파일 내용·키) — 사람이 읽을 글이 아니고, 아래 정규식을 느리게 한다. */
const LONG_RUN = /[\w.%+-]{200,}/g
const MAX_DEPTH = 8
const REMOVED = '[removed]'

/** 공백·따옴표로 끊은 한 덩어리 — 주소를 찾는 단위. */
const CHUNK = /[^\s"`<>]+/g
const QUERY_START = /^[?#][\w.%[\]-]+=/
const KEY_VALUE_CHAIN = /^[\w.%[\]-]+=[^&]*(?:&[\w.%[\]-]+=[^&]*)+$/
const SCRIPT_FILE = /\.(?:[cm]?[jt]sx?|css)$/
const LINE_COLUMN = /(?::\d{1,7}){1,2}\)?$/

const TOKEN_CHARS = /[\w-]{32,}/g
/** 공유 링크의 열쇠 — /r/… 와 /shared/… 는 이 글자만 알면 남의 결과가 열린다. 영어 낱말뿐인 주소는 둔다. */
const SHARE_KEY = /(\/(?:r|shared|share)\/|:share:)(?=[\w-]*[A-Z\d])[\w-]{8,}/g
const LETTER_DIGIT_TURN = /[A-Za-z](?=\d)|\d(?=[A-Za-z])/g
/** %40 으로 적힌 이메일(주소 안). 일반 이메일은 redactSecrets 가 지운다. */
const ENCODED_EMAIL = /[\w.+-]{1,64}%40[\w-]{1,63}(?:\.[\w-]{1,63})+/gi

/** 날짜(연도를 보고 정한다) 또는 7자리 이상 붙은 숫자 또는 9자리 이상 띄어 쓴 숫자. */
const DATE_OR_NUMBER =
  /\b(\d{4})([-/.])\d{1,2}\2\d{1,2}(?!\d)(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?)?|\d{7,}|\d(?:[ ().-]{0,2}\d){8,}/g
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}[.]?'
/** 해가 뒤에 오거나 말로 적은 날짜 — 01/15/1990, 15.01.1990, 1990년 1월 15일, Jan 15, 1990, 15 Jan 1990. */
const WRITTEN_DATE = new RegExp(
  [
    '\\b\\d{1,2}([-/.])\\d{1,2}\\1(\\d{4})(?!\\d)',
    '(\\d{4})년 {0,2}\\d{1,2}월(?: {0,2}\\d{1,2}일)?',
    `\\b${MONTH} \\d{1,2}(?:st|nd|rd|th)?,? (\\d{4})(?!\\d)`,
    `\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH},? (\\d{4})(?!\\d)`,
  ].join('|'),
  'gi'
)
const FIRST_BIRTH_YEAR = 1900
const LAST_BIRTH_YEAR = 2015

/** 값이 통째로 개인정보이거나 비밀인 이름. 'name' 은 OS·브라우저·오류 이름에도 쓰여 넣지 않는다. */
const PRIVATE_KEY =
  /cookie|authorization|token|secret|passw|api[-_]?key|e-?mail|birth|latitude|longitude|phone|query_?string|(?:http|url)\.query|question|prompt/i
/** 숫자여도 개인정보인 이름 — 'tokens: 1200' 같은 개수는 남긴다. */
const PRIVATE_NUMBER_KEY = /birth|latitude|longitude|phone|^(?:lat|lng|lon)$/i
/** 글자 안에 적힌 `question: "…"`, `"birthDate":"…"` 의 값. */
const QUOTED_PRIVATE_VALUE =
  /\b([\w.-]{0,40}(?:birth|e-?mail|question|prompt|passw|phone)[\w.-]{0,40}["'`]?\s{0,3}[:=]\s{0,3})(["'`])(?:\\.|(?!\2)[^\\])*\2/gi

/** 어떤 기기·언어였는지만 알려 주는 헤더. */
const KEPT_HEADERS = new Set(['user-agent', 'accept-language', 'content-type', 'host', 'referer'])
/** Sentry 가 기기·서버에 대해 스스로 채우는 칸 — 고객이 적은 내용이 들어가지 않는다. */
const MACHINE_CONTEXTS = new Set([
  'device',
  'os',
  'runtime',
  'browser',
  'app',
  'culture',
  'cloud_resource',
])

/** 주소의 쿼리·해시를 뗀다. 스크립트 주소 뒤의 줄 번호(:12:34)는 남긴다. */
function cutQuery(chunk: string): string {
  const cut = chunk.search(/[?#]/)
  if (cut < 0) return KEY_VALUE_CHAIN.test(chunk) ? '[query]' : chunk
  const isQuery = QUERY_START.test(chunk.slice(cut))
  if (cut === 0) return isQuery ? '[query]' : chunk
  const slash = chunk.indexOf('/')
  if (!isQuery && (slash < 0 || slash > cut)) return chunk
  const address = chunk.slice(0, cut)
  const line = SCRIPT_FILE.test(address) ? (LINE_COLUMN.exec(chunk)?.[0] ?? '') : ''
  return address + line
}

/** 태어난 해일 수 있는 해의 날짜만 지운다 — 요즘 날짜는 오류를 찾는 데 필요하다. */
function dateOrMask(match: string, year: string): string {
  const y = Number(year)
  return y >= FIRST_BIRTH_YEAR && y <= LAST_BIRTH_YEAR ? '[date]' : match
}

/** 글자 하나에서 개인정보를 지운다. */
export function cleanReportText(text: string): string {
  const short = text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text
  const noQuery = short.replace(LONG_RUN, '[long]').replace(CHUNK, cutQuery)
  const noTokens = noQuery
    .replace(ENCODED_EMAIL, '[email]')
    .replace(SHARE_KEY, '$1[token]')
    .replace(TOKEN_CHARS, (run) =>
      // 글자와 숫자가 자주 뒤섞이면 토큰, 아니면 이름(year-report-settle-…)이다.
      (run.match(LETTER_DIGIT_TURN)?.length ?? 0) >= 4 ? '[token]' : run
    )
  return redactSecrets(noTokens)
    .replace(QUOTED_PRIVATE_VALUE, `$1$2${REMOVED}$2`)
    .replace(WRITTEN_DATE, (match: string, _mark, ...years: (string | undefined)[]) =>
      dateOrMask(match, years.slice(0, 4).find(Boolean) ?? '')
    )
    .replace(DATE_OR_NUMBER, (match: string, year?: string) =>
      year ? dateOrMask(match, year) : '[number]'
    )
}

/** 1e10 이상의 정수는 전화·카드 번호일 수 있다. 지금 무렵의 시각(ms)은 그대로 둔다. */
function isLongNumber(n: number): boolean {
  return Number.isInteger(n) && Math.abs(n) >= 1e10 && !(n > 1.5e12 && n < 2.5e12)
}

function cleanValue(value: unknown, depth: number): unknown {
  if (typeof value === 'string') return cleanReportText(value)
  if (typeof value === 'number') return isLongNumber(value) ? '[number]' : value
  if (!value || typeof value !== 'object') return value
  if (depth >= MAX_DEPTH) return REMOVED
  if (Array.isArray(value)) return value.map((v) => cleanValue(v, depth + 1))
  return cleanRecord(value as Record<string, unknown>, depth + 1)
}

function cleanRecord<T extends Record<string, unknown>>(record: T, depth = 0): T {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(record)) {
    const isPrivate =
      typeof value === 'number'
        ? PRIVATE_NUMBER_KEY.test(key)
        : (typeof value === 'string' || (typeof value === 'object' && value !== null)) &&
          PRIVATE_KEY.test(key)
    out[key] = isPrivate ? REMOVED : cleanValue(value, depth)
  }
  return out as T
}

type ReportRequest = NonNullable<ReportEvent['request']>
type ReportException = NonNullable<NonNullable<ReportEvent['exception']>['values']>[number]

function cleanRequest(request: ReportRequest): ReportRequest {
  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    if (KEPT_HEADERS.has(name.toLowerCase())) headers[name] = cleanReportText(String(value))
  }
  return {
    ...(request.method ? { method: request.method } : {}),
    ...(request.url ? { url: cleanReportText(request.url) } : {}),
    ...(Object.keys(headers).length ? { headers } : {}),
  }
}

/** 코드 파일 주소는 쿼리만 뗀다. 화면 안에 적힌 스크립트는 화면 주소가 파일 이름이 된다. */
function cleanFile(file: string): string {
  const address = cutQuery(file)
  return SCRIPT_FILE.test(address) ? address : cleanReportText(address)
}

function cleanException(exception: ReportException): ReportException {
  const { value, stacktrace, mechanism } = exception
  return {
    ...exception,
    ...(value ? { value: cleanReportText(value) } : {}),
    ...(mechanism?.data ? { mechanism: { ...mechanism, data: cleanRecord(mechanism.data) } } : {}),
    ...(stacktrace
      ? {
          stacktrace: {
            ...stacktrace,
            frames: stacktrace.frames?.map(({ vars: _vars, ...frame }) => ({
              ...frame,
              ...(frame.filename ? { filename: cleanFile(frame.filename) } : {}),
              ...(frame.abs_path ? { abs_path: cleanFile(frame.abs_path) } : {}),
            })),
          },
        }
      : {}),
  }
}

function cleanContexts(contexts: NonNullable<ReportEvent['contexts']>): ReportEvent['contexts'] {
  const out: Record<string, unknown> = {}
  for (const [name, context] of Object.entries(contexts)) {
    if (!context || MACHINE_CONTEXTS.has(name)) out[name] = context
    // trace 의 번호(trace_id·span_id)는 추적에 쓰는 값이라 그대로 두고 data 만 본다.
    else if (name === 'trace')
      out[name] = { ...context, ...(context.data ? { data: cleanValue(context.data, 0) } : {}) }
    else out[name] = cleanRecord(context)
  }
  return out as ReportEvent['contexts']
}

function clean<T extends ReportEvent>(event: T): T {
  const out: T = { ...event }
  if (out.message) out.message = cleanReportText(out.message)
  if (out.transaction) out.transaction = cleanReportText(out.transaction)
  if (out.logentry) out.logentry = cleanRecord(out.logentry)
  if (out.exception?.values) {
    out.exception = { ...out.exception, values: out.exception.values.map(cleanException) }
  }
  // 소스맵은 스택의 파일 주소와 같은 주소로 찾는다 — 똑같이 떼야 코드 위치가 그대로 보인다.
  if (out.debug_meta?.images) {
    out.debug_meta = {
      ...out.debug_meta,
      images: out.debug_meta.images.map((image) =>
        image.type === 'sourcemap' ? { ...image, code_file: cleanFile(image.code_file) } : image
      ),
    }
  }
  if (out.breadcrumbs) {
    out.breadcrumbs = out.breadcrumbs.map((b) => ({
      ...b,
      ...(b.message ? { message: cleanReportText(b.message) } : {}),
      ...(b.data ? { data: cleanRecord(b.data) } : {}),
    }))
  }
  if (out.request) out.request = cleanRequest(out.request)
  if (out.user) out.user = out.user.id === undefined ? undefined : { id: out.user.id }
  if (out.tags) out.tags = cleanRecord(out.tags)
  if (out.extra) out.extra = cleanRecord(out.extra)
  if (out.contexts) out.contexts = cleanContexts(out.contexts)
  if (out.spans) {
    out.spans = out.spans.map((span) => ({
      ...span,
      ...(span.description ? { description: cleanReportText(span.description) } : {}),
      ...(span.data ? { data: cleanRecord(span.data) } : {}),
    }))
  }
  return out
}

/** 보내기 직전의 보고에서 개인정보를 지운 사본을 돌려준다. throw 하지 않는다. */
export function cleanErrorReport<T extends ReportEvent>(event: T): T {
  try {
    return clean(event)
  } catch {
    // 지우지 못했으면 내용은 보내지 않는다 — 오류가 있었다는 사실만.
    const { event_id, timestamp, level, platform, environment, release, type } = event
    return {
      event_id,
      timestamp,
      level,
      platform,
      environment,
      release,
      type,
      message: 'report could not be cleaned',
    } as T
  }
}
