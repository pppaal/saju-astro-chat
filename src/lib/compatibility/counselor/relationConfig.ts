import type { Relation } from '@/lib/compatibility/relationTypes'

/**
 * 궁합 폼에서 사용자가 고르는 관계 유형의 단일 소스.
 *
 * - `key`   : DB 저장 / LLM 주입에 쓰는 값 (Relation 타입과 lockstep)
 * - `labelKo/labelEn` : 폼 <select> 및 LLM 라벨용
 * - `tone`  : 시스템 프롬프트의 [관계 유형별 상담 톤] 블록에 한 줄로 주입돼,
 *             AI 가 레지스터를 맞추게 한다 (예: friend 페어엔 결혼 얘기 X).
 * - `romantic` : 끌림/결혼 프레이밍이 어울리는 관계인지.
 *
 * 원래 claude/premium-profile-dashboard-zghGG 에서 만들었으나 머지 누락됐던
 * relationConfig 를 현재 main 의 Relation 키 체계(lover·sibling 유지)에 맞춰
 * 복원 + 확장(crush/engaged/ex/business 추가).
 */
export interface RelationOption {
  key: Relation
  labelKo: string
  labelEn: string
  /** [관계 유형별 상담 톤] 블록에 들어가는 한 줄 디렉티브 (ko). */
  tone: string
  /** 같은 디렉티브의 영어판 — EN 세션 system prompt 누출 방지(toneEn 없으면 ko 가 샜다). */
  toneEn: string
  /**
   * 판단을 맡기는 지시문(COUNSELOR_VARIANT, prompts/counselorEvidence)에 붙는 줄 — 위의 줄이 그 지시문과 부딪히는
   * 관계에만 있다. 상대의 마음, 묻지 않은 때, 볼 자리를 정해 주는 말만 뺐다.
   */
  freeTone?: { ko: string; en: string }
  /** 끌림/결혼 프레이밍이 어울리면 true. */
  romantic: boolean
}

const RELATION_OPTIONS: readonly RelationOption[] = [
  {
    key: 'lover',
    labelKo: '연인',
    labelEn: 'Partner',
    tone: '끌림, 일상의 조화, 갈등 해소, 장기 가능성. 결혼 얘기는 사용자가 꺼내거나 이야기 중에 자연스러울 때만.',
    toneEn:
      'Attraction, day-to-day harmony, resolving conflict, long-term potential. Bring up marriage only if the user raises it or it comes up naturally.',
    romantic: true,
  },
  {
    key: 'crush',
    labelKo: '썸/관심',
    labelEn: 'Crush / Talking',
    tone: '다가가는 방법, 상대의 마음, 타이밍. 단정 짓지 않고 가능성으로.',
    toneEn:
      'How to approach, what they may be feeling, timing. Frame as possibility, never as certainty.',
    freeTone: {
      ko: '다가가는 방법. 단정 짓지 않고 가능성으로.',
      en: 'How to approach. Frame as possibility, never as certainty.',
    },
    romantic: true,
  },
  {
    key: 'spouse',
    labelKo: '부부',
    labelEn: 'Spouse',
    tone: '함께 쌓아 온 시간, 가족·자녀 영향, 위기 회복, 다시 가까워지는 길.',
    toneEn:
      'The long-shared bond, family/children dynamics, recovering from crises, growing close again.',
    romantic: true,
  },
  {
    key: 'engaged',
    labelKo: '예비부부',
    labelEn: 'Engaged',
    tone: '결혼 전 점검. 부부싸움 패턴, 양가 조율, 시작 시기.',
    toneEn:
      'Pre-marriage check-in: conflict patterns, aligning both families, timing of the start.',
    freeTone: {
      ko: '결혼 전 점검. 부부싸움 패턴, 양가 조율.',
      en: 'Pre-marriage check-in: conflict patterns, aligning both families.',
    },
    romantic: true,
  },
  {
    key: 'ex',
    labelKo: '헤어진 사이',
    labelEn: 'Ex',
    tone: '재결합 추천보다는 그 관계에서 배운 것, 다음 관계를 위한 자세. 사용자가 명시적으로 다시 만날지를 물을 때만 가능성 언급.',
    toneEn:
      'Focus on what was learned and the posture for the next relationship rather than recommending reunion. Mention getting back together only if the user explicitly asks.',
    romantic: true,
  },
  {
    key: 'friend',
    labelKo: '친구',
    labelEn: 'Friend',
    tone: '우정, 신뢰, 함께 성장.',
    toneEn: 'Friendship, trust, growing together.',
    romantic: false,
  },
  {
    key: 'family',
    labelKo: '가족',
    labelEn: 'Family',
    tone: '세대 차이, 소통 패턴, 거리감 조율.',
    toneEn: 'Generation gap, communication patterns, tuning distance.',
    romantic: false,
  },
  {
    key: 'sibling',
    labelKo: '형제자매',
    labelEn: 'Sibling',
    tone: '함께 자란 시간, 성향 차이, 역할·책임 분담, 오래가는 유대.',
    toneEn:
      'Growing up together, temperament differences, sharing roles/responsibility, a lasting bond.',
    romantic: false,
  },
  {
    key: 'colleague',
    labelKo: '동료/직장',
    labelEn: 'Colleague',
    tone: '협업 스타일, 의사결정 방식, 마찰 줄이는 길. 사적 감정은 다루지 않음.',
    toneEn:
      'Collaboration style, decision-making, reducing friction. Do not touch personal feelings.',
    romantic: false,
  },
  {
    key: 'business',
    labelKo: '비즈니스 파트너',
    labelEn: 'Business partner',
    tone: '이해관계, 신뢰, 의사결정 호흡. 점성·사주의 재물·관운 자리를 중점.',
    toneEn:
      'Shared interests, trust, decision-making rhythm. Center the wealth/career placements in astrology and saju.',
    freeTone: {
      ko: '이해관계, 신뢰, 의사결정 호흡.',
      en: 'Shared interests, trust, decision-making rhythm.',
    },
    romantic: false,
  },
  {
    key: 'other',
    labelKo: '기타',
    labelEn: 'Other',
    tone: '사용자가 자유 텍스트로 적은 맥락을 그대로 존중하고, 거기에 맞춰 톤 조절.',
    toneEn: 'Respect the free-text context the user wrote and tune the tone to it.',
    romantic: false,
  },
] as const

/**
 * 연인으로 읽지 않는 두 사람에게 붙는 둘째 줄 — 위 지침은 사랑을 중심으로 쓰여 있다. 사주만 · 점성만 읽는
 * 답에도 붙으므로 두 체계의 낱말은 쓰지 않는다.
 */
const NOT_A_COUPLE = {
  ko: '연인으로 읽지 않아요. 위에서 사랑·배우자·끌림을 말하는 곳은 둘이 어떻게 지내고, 믿고, 함께 해 나가는지로 읽어요. 둘 사이의 끌림·연애·결혼 이야기는 하지 않아요.',
  en: 'Not read as a couple: where the instructions above speak of love, a partner or attraction, read how the two get along, trust each other and do things together. Nothing about attraction, romance or marriage between them.',
}

/**
 * 연애 신호(배우자 별 · 일지 합 · 끌림 …)와 연애의 해를 실을 사이인가 — 연인 · 부부 같은 사이와, 무슨 사이인지
 * 모르는 '기타'(안 고름 포함). 친구 · 가족 · 형제자매 · 동료 · 동업자에겐 싣지 않는다(배우자 별이 뜻이 없다).
 */
export const mayBeACouple = (relation: Relation | string | undefined | null): boolean => {
  const r = getRelation(relation)
  return r.romantic || r.key === 'other'
}

const RELATION_MAP: Record<Relation, RelationOption> = RELATION_OPTIONS.reduce(
  (acc, opt) => {
    acc[opt.key] = opt
    return acc
  },
  {} as Record<Relation, RelationOption>
)

/** key 로 관계 옵션 조회. 모르는 값이면 'other' 폴백. */
export function getRelation(key: Relation | string | undefined | null): RelationOption {
  if (key && key in RELATION_MAP) {
    return RELATION_MAP[key as Relation]
  }
  return RELATION_MAP.other
}

/**
 * 시스템 프롬프트에 붙일 [관계 유형별 상담 톤] 블록 생성.
 * relation 이 없거나 anchor 단독이면 빈 문자열(주입 안 함).
 * 만 18세가 안 된 사람이 있으면(friendsOnly) 연인 · 부부 같은 사이와 '기타'도 친구 톤이다. 친구 · 가족 ·
 * 형제자매 · 동료 · 동업자에게는 연인으로 읽지 않는다는 줄(NOT_A_COUPLE)이 함께 붙는다.
 * judgement: 판단을 맡기는 지시문에 붙인다(counselorPlan) — freeTone 이 있으면 그 줄이다.
 */
export function buildRelationToneBlock(
  relation: Relation | string | undefined | null,
  locale: 'ko' | 'en',
  note?: string,
  friendsOnly = false,
  judgement = false
): string {
  if (!relation) return ''
  const opt = friendsOnly && mayBeACouple(relation) ? RELATION_MAP.friend : getRelation(relation)
  const label = locale === 'ko' ? opt.labelKo : opt.labelEn
  const ctx = opt.key === 'other' && note?.trim() ? `${label} (${note.trim()})` : label
  const plain = mayBeACouple(opt.key) ? '' : `\n- ${NOT_A_COUPLE[locale]}`
  const tone = (judgement && opt.freeTone) || { ko: opt.tone, en: opt.toneEn }
  return locale === 'ko'
    ? `\n[관계 유형별 상담 톤 — ${ctx}]\n- ${tone.ko}${plain}`
    : `\n[Relationship-type counseling tone — ${ctx}]\n- ${tone.en}${plain}`
}
