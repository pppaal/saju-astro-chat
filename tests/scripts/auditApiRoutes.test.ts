/**
 * API 감사 스크립트(scripts/audit-api-routes.mjs)의 손검사 가드 — D29.
 *
 * 정적 스캔이 짚는 플래그(미들웨어 없음 · 검증 신호 없음 · 인증 없는 mutation)는 전부
 * documentedExceptions 에 사람이 확인한 사유가 있어야 한다. 새 라우트가 사유 없이 걸리거나,
 * 고쳐서 더는 안 걸리는 라우트의 사유가 남아 있으면(낡은 예외) 여기서 실패한다.
 * `--dry` 라 리포트 파일은 건드리지 않는다.
 */
import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const ROOT = process.cwd()
const SCRIPT = path.join(ROOT, 'scripts', 'audit-api-routes.mjs')

describe('audit:api hand-check guard', () => {
  it('every static flag has a documented reason and no exception is stale', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--check', '--dry'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    // 실패하면 stderr 에 UNDOCUMENTED / STALE EXCEPTION 줄이 찍힌다 — 그 라우트를 손검사하고
    // scripts/audit-api-routes.mjs 의 documentedExceptions 에 사유를 넣거나 지운다.
    expect(run.stderr).toBe('')
    expect(run.status).toBe(0)
  })
})
