// 관리자 기록 이름 — 서버가 쓰는 모든 action 코드에 한국어 이름이 있는지(이름 없는 코드는 실패).

import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  AUDIT_ACTION_FALLBACK,
  AUDIT_ACTION_LABELS,
  auditActionLabel,
} from '@/lib/admin/auditActions'

const ROOT = path.resolve(__dirname, '../../..')
const SCAN = ['src/app/api/admin', 'src/lib/social/agent', 'src/lib/admin', 'src/lib/auth']

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return tsFiles(full)
    return /\.tsx?$/.test(name) ? [full] : []
  })
}

/** 기록에 쓰는 코드 — `action: '…'` 와 social.* / push.* 코드 문자열. 주석 줄은 뺀다. */
function usedCodes(): Map<string, string> {
  const found = new Map<string, string>()
  for (const file of SCAN.flatMap((d) => tsFiles(path.join(ROOT, d)))) {
    if (file.endsWith('auditActions.ts')) continue
    const source = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    const patterns = [
      /\baction:\s*'([a-z_.]+)'/g,
      /'((?:social\.(?:agent|draft|pause|direction|publish_card|comment|insights)|push)\.[a-z_]+)'/g,
    ]
    for (const re of patterns) {
      for (const m of source.matchAll(re)) found.set(m[1], path.relative(ROOT, file))
    }
  }
  return found
}

describe('auditActions — 이름 목록', () => {
  it('서버가 쓰는 모든 코드에 이름이 있다', () => {
    const used = usedCodes()
    // 스캔이 빈손이면 이 테스트는 아무것도 지키지 못한다.
    expect(used.size).toBeGreaterThan(15)
    const missing = [...used].filter(([code]) => !(code in AUDIT_ACTION_LABELS))
    expect(missing).toEqual([])
  })

  it('이름은 짧은 한국어이고 영어 코드가 아니다', () => {
    for (const [code, label] of Object.entries(AUDIT_ACTION_LABELS)) {
      expect(label, code).toMatch(/[가-힣]/)
      expect(label.length, code).toBeLessThanOrEqual(22)
      expect(label, code).not.toMatch(/[_.]/)
    }
  })

  it('이름이 서로 겹치지 않는다', () => {
    const labels = Object.values(AUDIT_ACTION_LABELS)
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('모르는 코드는 코드를 보여 주지 않는다', () => {
    expect(auditActionLabel('grant_credits')).toBe('크레딧 지급')
    expect(auditActionLabel('social.draft.approve')).toBe('글 승인')
    for (const odd of ['old.code.nobody_knows', '', null, undefined, 'constructor', 'toString']) {
      expect(auditActionLabel(odd)).toBe(AUDIT_ACTION_FALLBACK)
    }
    expect(AUDIT_ACTION_FALLBACK).toBe('기타 작업')
  })
})
