/**
 * 유저 상세 타임라인의 원장 사유 라벨 — 앱이 환불 함수에 넘기는 모든 사유 코드에
 * 한국어 라벨이 있어야 한다. 없으면 한국어 화면에 영문 코드(tarot_empty_reading 등)가
 * 그대로 나온다.
 *
 * 소스(src/**)에서 이름에 refund 가 들어간 함수 호출(refundCredits, refundCreditsOnce,
 * refundTurn, refundChargedTurn, claimBonusPurchaseForRefund …)의 인자 중 snake_case
 * 문자열을 모두 모아 TX_REASON_LABEL 에 있는지 본다. 주석은 지운 뒤 찾는다(예시 코드 제외).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import { TX_REASON_LABEL } from '@/lib/admin/ledgerLabels'
import { TURN_REFUND_REASON } from '@/lib/credits/turnCharges'
import {
  YEAR_REPORT_FAIL_REASONS,
  YEAR_REPORT_REFUND_RETRY_REASON,
  yearReportLedgerReason,
} from '@/lib/destiny/yearReport/service'

const SRC = path.resolve(__dirname, '../../../src')

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) out.push(full)
  }
  return out
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

/** open 괄호부터 짝이 맞는 닫는 괄호까지의 인자 텍스트. */
function callArgs(src: string, openIdx: number): string {
  let depth = 0
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === '(') depth += 1
    else if (src[i] === ')') {
      depth -= 1
      if (depth === 0) return src.slice(openIdx + 1, i)
    }
  }
  return ''
}

function refundReasonLiterals(): Map<string, string[]> {
  const found = new Map<string, string[]>()
  for (const file of sourceFiles(SRC)) {
    const src = stripComments(readFileSync(file, 'utf8'))
    const re = /\b([A-Za-z_]*[Rr]efund[A-Za-z_]*)(\?\.)?\(/g
    let m: RegExpExecArray | null
    while ((m = re.exec(src))) {
      if (/function\s+$/.test(src.slice(Math.max(0, m.index - 12), m.index))) continue
      const args = callArgs(src, m.index + m[0].length - 1)
      for (const lit of args.matchAll(/'([a-z][a-z0-9]*(?:_[a-z0-9]+)+)'/g)) {
        const where = `${path.relative(SRC, file)} ${m[1]}()`
        found.set(lit[1], [...(found.get(lit[1]) ?? []), where])
      }
    }
  }
  return found
}

describe('TX_REASON_LABEL', () => {
  const reasons = refundReasonLiterals()

  it('finds the refund reasons the app writes', () => {
    // 스캐너가 실제로 동작하는지 — 알려진 사유가 잡혀야 한다.
    expect([...reasons.keys()]).toEqual(
      expect.arrayContaining(['tarot_empty_reading', 'counselor_stream_empty', 'api_error'])
    )
  })

  it('has a Korean label for every refund reason in the source', () => {
    const missing = [...reasons.entries()]
      .filter(([code]) => !TX_REASON_LABEL[code])
      .map(([code, where]) => `${code} (${where[0]})`)
    expect(missing).toEqual([])
  })

  it('has a label for every reason of a counselor answer that did not reach its end', () => {
    expect(Object.values(TURN_REFUND_REASON).filter((code) => !TX_REASON_LABEL[code])).toEqual([])
  })

  it('has a label for every year-report fail reason (passed as a variable, not a literal)', () => {
    const missing = [
      ...YEAR_REPORT_FAIL_REASONS.map(yearReportLedgerReason),
      YEAR_REPORT_REFUND_RETRY_REASON,
    ].filter((code) => !TX_REASON_LABEL[code])
    expect(missing).toEqual([])
  })

  it('uses Korean text for every label', () => {
    for (const [code, label] of Object.entries(TX_REASON_LABEL)) {
      expect(label, code).toMatch(/[가-힣]/)
    }
  })
})
