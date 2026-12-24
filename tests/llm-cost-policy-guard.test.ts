// tests/llm-cost-policy-guard.test.ts
//
// 가드(=훅): LLM 비용 결정(모델 선택)을 라우트마다 흩뿌리는 "두더지 잡기"
// 패턴의 재발을 소스 레벨로 막는다.
//
// 근본 원인: 예전엔 각 라우트가 `model: PREMIUM_CLAUDE_MODEL` 을 직접 박았다.
// 새 기능이 생길 때마다 비싼 모델(Sonnet)을 실수로/무의식적으로 고를 수 있었고,
// 비용이 새면 라우트를 하나씩 땜질해야 했다.
//
// 해결: 모델·출력 cap·이어쓰기 횟수는 src/lib/config/llm-policy.ts (SSOT)가
// 정하고, 라우트는 `feature` 라벨만 넘긴다. 이 가드는 그 규칙이 깨지지 않게
// 강제한다 — 어떤 라우트가 다시 모델을 직접 고르면 CI 가 잡는다.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'
import {
  resolveLlmPolicy,
  LLM_POLICY,
  modelAlwaysThinks,
  modelRejectsSampling,
  modelSupportsPrefill,
} from '@/lib/config/llm-policy'
import { PREMIUM_CLAUDE_MODEL } from '@/lib/llm/claude'

const API_ROOT = resolve(process.cwd(), 'src/app/api')

/** src/app/api 아래 모든 route.ts 경로를 재귀 수집. */
function findRouteFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...findRouteFiles(full))
    else if (entry.name === 'route.ts') out.push(full)
  }
  return out
}

describe('LLM 비용 정책 가드(=훅) — 모델 선택 분산 재발 방지', () => {
  it('어떤 API 라우트도 PREMIUM_CLAUDE_MODEL 을 직접 쓰지 않는다 (feature 라벨 경유)', () => {
    const offenders: string[] = []
    for (const file of findRouteFiles(API_ROOT)) {
      const src = readFileSync(file, 'utf8')
      // 모델을 직접 import/선택하는 패턴. 메트릭 태그용으로 정책에서 해석한
      // 모델명(resolveLlmPolicy(...).model)을 쓰는 건 허용 — 그건 분산이 아니다.
      if (/\bPREMIUM_CLAUDE_MODEL\b/.test(src)) {
        offenders.push(file.replace(process.cwd() + '/', ''))
      }
    }
    expect(
      offenders,
      `라우트가 모델을 직접 고르고 있다. model 대신 feature 라벨을 넘기고 ` +
        `모델은 src/lib/config/llm-policy.ts 에서 정하라:\n  ${offenders.join('\n  ')}`
    ).toEqual([])
  })

  it('정책 표가 의도한 모델 배정을 유지한다 (타로 Haiku, 운명·궁합 상담만 상담 모델)', () => {
    const HAIKU = 'claude-haiku-4-5-20251001'
    const COUNSELOR = 'claude-sonnet-5-5'
    // 기본(미등록 feature) 은 항상 싼 모델.
    expect(resolveLlmPolicy().model).toBe(HAIKU)
    expect(resolveLlmPolicy('default').model).toBe(HAIKU)
    // 비용 절감으로 Haiku 다운그레이드한 유료 기능들.
    expect(resolveLlmPolicy('tarot.interpret').model).toBe(HAIKU)
    expect(resolveLlmPolicy('tarot.followup').model).toBe(HAIKU)
    // 두 상담 채널(운명·궁합)은 원자료를 직접 교차 판단 → 같은 상담 모델 (블라인드 측정).
    expect(resolveLlmPolicy('counselor.realtime').model).toBe(COUNSELOR)
    expect(resolveLlmPolicy('compatibility.counselor').model).toBe(COUNSELOR)
    // 무료 데일리 타로는 싼 모델 유지.
    expect(resolveLlmPolicy('tarot.daily').model).toBe(HAIKU)
    // 유료 신년 리포트(1회 장문)는 운명 상담사와 같은 상담 모델.
    expect(resolveLlmPolicy('year.report').model).toBe(COUNSELOR)
  })

  it('신년 리포트 정책: ~2,500단어 한 편이 한 요청 cap 안에 들어간다 (생각 끔)', () => {
    const p = resolveLlmPolicy('year.report')
    // 2,500 영어 단어 ≈ 3,300 토큰(+새 토크나이저 ~30%) — cap 이 그보다 넉넉해야 이어쓰기 없이 끝난다.
    expect(p.maxOutputTokens).toBeGreaterThanOrEqual(6000)
    expect(p.maxTotalOutputChars).toBeGreaterThanOrEqual(20000)
    expect(p.thinking).toBe('off')
  })

  it('상담 정책: 생각 끔 + effort low + 출력 cap (운명 3500 · 궁합 6500)', () => {
    expect(resolveLlmPolicy('counselor.realtime')).toEqual({
      model: 'claude-sonnet-5-5',
      maxOutputTokens: 3500,
      maxContinuations: 2,
      maxTotalOutputChars: 24000,
      effort: 'low',
      thinking: 'off',
    })
    expect(resolveLlmPolicy('compatibility.counselor')).toEqual({
      model: 'claude-sonnet-5-5',
      maxOutputTokens: 6500,
      maxContinuations: 2,
      maxTotalOutputChars: 24000,
      effort: 'low',
      thinking: 'off',
    })
  })

  it("thinking 'off' 정책은 effort 를 high 이하로 둔다 (between_tools 는 xhigh/max 에서 400)", () => {
    for (const [feature, policy] of Object.entries(LLM_POLICY)) {
      if (policy.thinking !== 'off') continue
      expect(['low', 'medium', 'high'], `${feature}.effort`).toContain(policy.effort)
    }
  })

  // Anthropic API 에서 은퇴한 모델 ID. 정책·프리미엄 상수가 이 중 하나를 가리키면 모든
  // 호출이 4xx → 자동 환불로 끝난다 (2026-11-30 Sonnet 4.5 은퇴 때 실제로 발생).
  // 새 은퇴 공지가 나오면 여기에 추가한다.
  const RETIRED_MODEL_IDS = [
    'claude-sonnet-4-5-20250929',
    'claude-sonnet-4-20250514',
    'claude-opus-4-20250514',
    'claude-opus-4-1-20250805',
  ]

  it('어떤 정책도 은퇴한 모델 ID 를 쓰지 않는다', () => {
    expect(RETIRED_MODEL_IDS).not.toContain(resolveLlmPolicy().model)
    for (const [feature, policy] of Object.entries(LLM_POLICY)) {
      expect(RETIRED_MODEL_IDS, `${feature}.model`).not.toContain(policy.model)
    }
    expect(RETIRED_MODEL_IDS).not.toContain(PREMIUM_CLAUDE_MODEL)
  })

  it('effort 를 받는 모델의 정책은 effort 를 명시한다 (미지정 시 high → 지연·토큰 증가)', () => {
    const EFFORT_MODELS = ['claude-sonnet-4-6', 'claude-sonnet-5-5', 'claude-opus-5-6']
    for (const [feature, policy] of Object.entries(LLM_POLICY)) {
      if (EFFORT_MODELS.includes(policy.model)) {
        expect(policy.effort, `${feature}.effort`).toBeDefined()
      }
    }
  })

  it('prefill 을 거부하는 모델은 modelSupportsPrefill=false (이어쓰기 400 방지)', () => {
    expect(modelSupportsPrefill('claude-sonnet-4-6')).toBe(false)
    expect(modelSupportsPrefill('claude-sonnet-5-5')).toBe(false)
    expect(modelSupportsPrefill('claude-opus-5-6')).toBe(false)
    expect(modelSupportsPrefill('claude-haiku-4-5-20251001')).toBe(true)
  })

  it('샘플링 파라미터를 거부하는 모델만 modelRejectsSampling=true (temperature 400 방지)', () => {
    expect(modelRejectsSampling('claude-sonnet-5-5')).toBe(true)
    expect(modelRejectsSampling('claude-opus-5-6')).toBe(true)
    expect(modelRejectsSampling('claude-sonnet-4-6')).toBe(false)
    expect(modelRejectsSampling('claude-haiku-4-5-20251001')).toBe(false)
  })

  it('src 어디에도 은퇴한 모델 ID 로 API 를 부르는 코드가 없다 (주석 제외)', () => {
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) {
          walk(full)
          continue
        }
        if (!/\.(ts|tsx)$/.test(name)) continue
        const code = readFileSync(full, 'utf8')
          .split('\n')
          .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
          .join('\n')
        for (const id of RETIRED_MODEL_IDS) {
          if (code.includes(`'${id}'`) || code.includes(`"${id}"`) || code.includes(`\`${id}\``)) {
            offenders.push(`${full.replace(process.cwd() + '/', '')}: ${id}`)
          }
        }
      }
    }
    walk(join(process.cwd(), 'src'))
    expect(offenders).toEqual([])
  })

  it('모든 정책의 출력 cap·이어쓰기 한도는 양수/유한 (비용 폭주 방지선)', () => {
    for (const [feature, policy] of Object.entries(LLM_POLICY)) {
      expect(policy.maxOutputTokens, `${feature}.maxOutputTokens`).toBeGreaterThan(0)
      expect(policy.maxContinuations, `${feature}.maxContinuations`).toBeGreaterThanOrEqual(0)
      expect(policy.maxTotalOutputChars, `${feature}.maxTotalOutputChars`).toBeGreaterThan(0)
    }
  })

  it('AI 가 쓰는 신년 리포트: 한 번에 끝낸다 — 이어쓰기 없음, 생각 몫 포함 16000, 170초', () => {
    const p = resolveLlmPolicy('year.ai')
    expect(p).toEqual({
      model: 'claude-opus-5-6',
      maxOutputTokens: 16000,
      maxContinuations: 0,
      maxTotalOutputChars: 60000,
      effort: 'medium',
      timeoutMs: 170000,
    })
    // 생각을 끌 수 없고 temperature 도 시작한 답도 받지 않는 세대다.
    expect(modelAlwaysThinks(p.model)).toBe(true)
    expect(modelRejectsSampling(p.model)).toBe(true)
    expect(modelSupportsPrefill(p.model)).toBe(false)
  })
})
