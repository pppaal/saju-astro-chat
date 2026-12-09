/**
 * themeBreakdown.label (사주 신호명 KO) → EN 사전.
 * 엔진은 신호 이름을 KO 로 stamp 한 채 themeBreakdown 을 생성. UI 가 그대로
 * 노출하면 en 모드에서도 KO 가 보임. 응답 시점에 라벨 부분(십신·관계 등) 만
 * 영문으로 swap. 못 찾으면 KO 그대로.
 *
 * 우선순위: 가장 빈도 높은 십신 + 자주 나오는 관계 용어.
 */
import { SIBSIN_EN as SIBSIN_EN_BASE } from '@/lib/saju/sibsinLabels'
import { GEOKGUK_NAME_EN } from '@/lib/saju/geokgukNameEn'

// 십신 (10 Gods) — 사주 신호의 핵심. 10개 핵심 십신은 SSOT(sibsinLabels) 에서,
// 집계 star(관성/인성/재성/식상/비겁) 는 이 디라이버 고유 키라 spread 후 추가.
const SIBSIN_EN: Record<string, string> = {
  ...SIBSIN_EN_BASE,
  관성: 'Officer star',
  인성: 'Resource star',
  재성: 'Wealth star',
  식상: 'Output star',
  비겁: 'Companion star',
}

// 사주 관계·구조
const SAJU_REL_EN: Record<string, string> = {
  충: 'clash',
  합: 'combine',
  형: 'punish',
  해: 'harm',
  파: 'break',
  회: 'gather',
  공망: 'void',
  원진: 'resentment',
  지지합: 'branch combine',
  천간합: 'stem combine',
  지지충: 'branch clash',
  천간충: 'stem clash',
  지지형: 'branch punish',
  지지해: 'branch harm',
  지지파: 'branch break',
  자형: 'self-punish',
  암합: 'hidden combine',
  육합: 'six-combine',
  삼합: 'three-combine',
  반합: 'half-combine',
  방합: 'directional combine',
  회국: 'gathering combination',
  월지: 'month branch',
  년지: 'year branch',
  일지: 'day branch',
  시지: 'hour branch',
  월간: 'month stem',
  년간: 'year stem',
  일간: 'day stem',
  시간: 'hour stem',
  대운: 'decade luck',
  세운: 'annual luck',
  월운: 'monthly luck',
  일진: 'daily luck',
}

// 점성 용어
const ASTRO_EN: Record<string, string> = {
  컨정션: 'Conjunction',
  대립: 'Opposition',
  트라인: 'Trine',
  스퀘어: 'Square',
  섹스타일: 'Sextile',
  순행: 'direct',
  역행: 'retrograde',
  목성: 'Jupiter',
  토성: 'Saturn',
  화성: 'Mars',
  금성: 'Venus',
  수성: 'Mercury',
  해왕성: 'Neptune',
  천왕성: 'Uranus',
  명왕성: 'Pluto',
  태양: 'Sun',
  달: 'Moon',
  본명: 'natal',
}

// shinsal (date-detail 에 이미 있지만 themeBreakdown 도 자주 나옴).
// 영문은 interpretations.json name_en(정본)에 맞춰 dayTierEnMaps 와 동일하게 유지.
// translateSignalLabel(화면 라벨 치환)은 이 표가 이기고, 여기 없는 신살은 아래 정본
// SHINSAL_NAME_EN 으로 치환한다(캘린더 감사 ai-text-13 — 예전엔 이 표만 써서 한글이 샜다).
const SHINSAL_EN: Record<string, string> = {
  도화: 'Peach Blossom',
  천을귀인: 'Heavenly Benefactor',
  역마: 'Traveling Horse',
  화개: 'Floral Canopy',
  양인: 'Blade Edge',
  백호: 'White Tiger',
  괴강: 'Strong-Willed Star',
  천덕귀인: 'Heavenly Virtue',
  월덕귀인: 'Monthly Virtue',
  흉살: 'malefic',
  길성: 'lucky star',
}

// 신살 이름 KO→EN 정본 — 캘린더가 낼 수 있는 신살 전부(saju-shinsal SHINSAL_POLARITY 키 =
// 엔진 ShinsalHit kind)와 그 '~살' 별칭. 영문은 interpretations.json shinsal name_en(정본).
// 운명상담사 컨텍스트(counselorContext)·궁합 상담사(personalShinsal · sajuSynastryFormatter ·
// compatibilityCounselorPrompt)·Life 신살 줄(lifetimeFlow)이 shinsalNameEn 으로 이 표를 쓴다.
const SHINSAL_BASE_EN: Record<string, string> = {
  // 12신살
  장성: 'General Star',
  반안: 'Saddle Star',
  역마: 'Traveling Horse',
  육해: 'Six Harms Star',
  화개: 'Floral Canopy',
  겁살: 'Robbery Star',
  재살: 'Disaster Star',
  천살: 'Heavenly Disaster Star',
  월살: 'Withering Star',
  망신: 'Disgrace Star',
  지살: 'Earth Star',
  년살: 'Year Star',
  // 길성 (귀인·문창류)
  천을귀인: 'Heavenly Benefactor',
  태극귀인: 'Grand Polarity Star',
  천덕귀인: 'Heavenly Virtue',
  천덕: 'Heavenly Virtue',
  월덕귀인: 'Monthly Virtue',
  월덕: 'Monthly Virtue',
  천주귀인: 'Heavenly Granary Star',
  천관귀인: 'Heavenly Office Star',
  복성귀인: 'Fortune Star',
  암록: 'Hidden Stipend',
  금여성: 'Golden Carriage Star',
  금여: 'Golden Carriage',
  천의성: 'Healer Star',
  천문성: 'Heavenly Gate Star',
  문창: 'Literary Star',
  문창귀인: 'Literary Star',
  문곡: 'Literary Arts Star',
  학당귀인: "Scholar's Hall",
  // 록·왕 — 신살로서의 이름(interpretations shinsal). 12운성 임관(Office Entry)과 다르다.
  건록: 'Established Stipend',
  제왕: 'Peak Star',
  // 흉신·살
  도화: 'Peach Blossom',
  홍염: 'Red Charm Star',
  현침: 'Hanging Needle Star',
  고신: 'Solitary Star',
  과숙: 'Widow Star',
  괴강: 'Strong-Willed Star',
  양인: 'Blade Edge',
  백호: 'White Tiger',
  공망: 'Voidness',
  귀문관: 'Spirit Gate',
  원진: 'Resentment Star',
  천라지망: 'Heaven-Earth Net',
  삼재: 'Three Calamities Period',
}

/**
 * 신살 이름 → EN 정본 표 (별칭 '~살' 포함). 키가 '살'로 끝나지 않으면 '~살' 별칭을,
 * '살'로 끝나면(겁살·재살…) 그대로 — 부분 치환('장성살' → 'General Star살')이 생기지 않게
 * 긴 별칭 키도 표에 둔다.
 */
export const SHINSAL_NAME_EN: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    Object.entries(SHINSAL_BASE_EN).flatMap(([ko, en]) =>
      ko.endsWith('살')
        ? [[ko, en]]
        : [
            [ko, en],
            [`${ko}살`, en],
          ]
    )
  )
)

/** 신살 이름 하나의 EN — 표에 없으면 undefined (호출부가 폴백을 고른다). */
export function shinsalNameEn(name: string): string | undefined {
  return SHINSAL_NAME_EN[name] ?? SHINSAL_NAME_EN[name.replace(/살$/, '')]
}

// 글루/잔차 라벨 — 사주·점성 용어가 아닌 합성 문구. 전체 구절 단위로 치환
// (SORTED_TERMS 가 길이 desc 라 긴 구절이 먼저 매칭).
const GLUE_EN: Record<string, string> = {
  '그 외 다수 신호': 'other signals',
  활성: 'active',
  시진: 'hour pillar',
}

// 12운성 단계 — 라벨 *전체* 가 단계 이름일 때만(교차 칩의 사주 쪽 '건록' 등). 한 글자
// 단계(쇠·병·사·묘·절·태·양)는 부분 치환하면 다른 낱말('사주' 등)을 깨므로 정확 일치만.
// 화면 결은 DayTier 12운성 칩(dayTierEnMaps)과 같은 생활 프레임 — 공포어 직역을 피한다.
const TWELVE_STAGE_LABEL_EN: Record<string, string> = {
  장생: 'Fresh Start',
  목욕: 'Polishing',
  관대: 'Stepping Out',
  건록: 'Office Entry',
  임관: 'Office Entry',
  제왕: 'Peak Momentum',
  왕지: 'Peak Momentum',
  쇠: 'Past the Peak',
  병: 'Low Battery',
  사: 'Wrap-up',
  묘: 'Storage',
  절: 'Reset',
  태: 'Forming',
  양: 'Building',
}

// 화면 라벨 치환 표. 신살 EN 정본(SHINSAL_NAME_EN)·격국 이름을 *먼저* 깔고 기존 표가 덮는다 —
// 이미 있던 키의 EN 은 그대로, 예전에 한글로 새던 신살(천문성·반안 …)·격국만 새로 영문화된다
// (캘린더 감사 ai-text-13 · ui-run-03: translateSignalLabel('건록','en') 이 '건록' 이었다).
const ALL_TERMS: Record<string, string> = {
  ...SHINSAL_NAME_EN,
  ...GEOKGUK_NAME_EN,
  ...SIBSIN_EN,
  ...SAJU_REL_EN,
  ...ASTRO_EN,
  ...SHINSAL_EN,
  ...GLUE_EN,
}

// 긴 단어 먼저 매칭하도록 정렬 — "지지합" 이 "지지" 앞에 와야 함
const SORTED_TERMS = Object.keys(ALL_TERMS).sort((a, b) => b.length - a.length)

/**
 * KO 라벨 텍스트 안의 사주/점성 용어를 EN 으로 swap.
 * 못 매칭되는 잔존 KO 는 그대로 둠 — graceful.
 *
 * 예: "정관 월지 정해합" → "Direct Officer month branch ..."
 */
export function translateSignalLabel(koLabel: string, lang: 'ko' | 'en'): string {
  if (lang !== 'en' || !koLabel) return koLabel
  const exactStage = TWELVE_STAGE_LABEL_EN[koLabel.trim()]
  if (exactStage) return exactStage
  let out = koLabel
  for (const term of SORTED_TERMS) {
    if (out.includes(term)) {
      // 단순 replaceAll — 한국어는 토큰 경계 모호하므로 그냥 단어 swap
      out = out.split(term).join(ALL_TERMS[term])
    }
  }
  return out
}
