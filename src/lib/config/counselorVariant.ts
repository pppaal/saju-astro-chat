// src/lib/config/counselorVariant.ts
//
// 긴 답(COUNSELOR_FORM=long) 위에서 두 상담사의 구성을 견주는 스위치 — 서버에서만, 요청할 때 읽는다. 다섯 구성은
// 같은 라우트와 같은 계산을 쓰고, 여기 적힌 것만 다르다.
//  - 'a'(기본): 지금의 상담사 그대로.
//  - 'a-plus': a 와 같은 자료에 판단을 맡기는 지시문(prompts/counselorEvidence)만.
//  - 'e0': 그 지시문 + 원본 표 전부 + 지난 여섯 달 + 자료의 범위(destiny/evidence). 코드가 질문의 갈래를 보고 고르던
//    사실과 좋은 때 · 나쁜 때(destiny/mustTell)는 싣지 않는다.
//  - 'e1': e0 + 사주 · 점성술 · 자미두수의 관계 줄.
//  - 'e2': e1 + 시기마다의 관계 색인(점수도 판정도 없다).
// COUNSELOR_VARIANT 가 정확히 위의 값(앞뒤 공백 · 대소문자 무시)일 때만 그 구성이고, 나머지는 모두 'a'.
import { counselorForm, isLong } from './counselorForm'

export const COUNSELOR_VARIANTS = ['a', 'a-plus', 'e0', 'e1', 'e2'] as const
export type CounselorVariant = (typeof COUNSELOR_VARIANTS)[number]
/** 근거 구성의 단계 — 0: 원본 표와 범위, 1: 관계 줄까지, 2: 시기 색인까지. */
export type EvidenceLevel = 0 | 1 | 2

export interface CounselorPlan {
  variant: CounselorVariant
  /** 판단을 맡기는 지시문인가. */
  judgement: boolean
  /** 근거 구성이면 그 단계, 아니면 없다 — 없으면 자료도 글도 지금과 한 글자까지 같다. */
  evidence?: EvidenceLevel
}

const PLANS: Readonly<Record<CounselorVariant, CounselorPlan>> = {
  a: { variant: 'a', judgement: false },
  'a-plus': { variant: 'a-plus', judgement: true },
  e0: { variant: 'e0', judgement: true, evidence: 0 },
  e1: { variant: 'e1', judgement: true, evidence: 1 },
  e2: { variant: 'e2', judgement: true, evidence: 2 },
}

type Env = Record<string, string | undefined>

/** 이 요청의 구성 — 긴 답이 아니면(COUNSELOR_FORM=sheet · rules) 늘 'a'. */
export function counselorPlan(env: Env = process.env): CounselorPlan {
  const value = (env.COUNSELOR_VARIANT ?? '').trim().toLowerCase()
  const known = COUNSELOR_VARIANTS.find((v) => v === value)
  return PLANS[known && isLong(counselorForm(env)) ? known : 'a']
}
