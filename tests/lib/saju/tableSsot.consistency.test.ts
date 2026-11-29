/**
 * 사주 표 SSOT 정합 — 천간·지지 이름 배열과 천간/지지 → 오행 표가 정본(saju/constants)
 * 하나에서만 나오게 잠근다.
 *
 * 예전엔 이 표들이 15곳 남짓에 리터럴로 복사돼 있었다. D8 1단계(E0)는 그 복사본이 전부
 * 정본과 같음을 먼저 증명했고, 2단계(E17)는 파일 하나씩 정본 파생 export 로 바꿨다 —
 * STEM_NAMES · BRANCH_NAMES · STEM_HANGUL · BRANCH_HANGUL · STEM_ELEMENT_KO ·
 * BRANCH_ELEMENT_KO · STEM_ELEMENT_KEY · BRANCH_ELEMENT_KEY · ELEMENT_KO_TO_KEY. 교체할 때마다
 * 이 테스트가 앞뒤로 초록이었다(출력 동일).
 *
 * 정본: STEMS / BRANCHES (이름·오행·음양) — saju/constants. 오행 이름 ELEMENT_KO_TO_EN(`'Wood'`
 * 대문자 표기)과 파생 ELEMENT_KO_TO_KEY · ELEMENT_KEY_TO_EN 은 saju/elementNames(클라이언트 안전)에
 * 있고 constants 가 그대로 재export 한다. 한글 음은 saju/ganjiKo(STEM_KO / BRANCH_KO, 역방향
 * STEM_KO_TO_HAN / BRANCH_KO_TO_HAN). 클라이언트 번들 모듈은 constants 대신 elementNames · ganjiKo
 * 에서 읽는다(constants 는 모듈 최상위 표까지 실어 번들을 키운다 — viralArchetype 주석).
 *
 * 오행 표기가 두 벌이다: 정본 ELEMENT_KO_TO_EN 은 `'Wood'`, 캘린더·리포트 계층은 `'wood'`.
 * 여기선 `'wood'` 표기를 `ELEMENT_KO_TO_EN[ko].toLowerCase()` 로 따로 파생해 비교한다.
 *
 * CASES 의 각 줄은 예전 복사본 하나다. `via` 가 있으면 그 파일에 문자열 리터럴 복사본이 남아
 * 있지 않고 그 파생 export 를 정본 모듈(`from`, 기본 saju/constants)에서 import 하는지 본다(소스
 * 파싱 — 대부분 export 되지 않은 모듈 지역 상수였다). `removed` 는 읽는 곳이 없어 지운 복사본이다. `kept` 는 일부러
 * 남긴 리터럴(예: viralArchetype — 홈·Life 클라이언트 번들에 constants 를 싣지 않으려고)로,
 * 1단계처럼 리터럴을 읽어 정본 파생값과 비교한다. export 된
 * 복사본은 아래에서 import 해 값으로도 비교한다. saju.ts / unse.ts 의 G_BRANCH(양력월 →
 * 지지, 핫패스 결정론 배열)는 일부러 리터럴로 두고 값만 잠근다.
 */
import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import {
  STEMS,
  BRANCHES,
  ELEMENT_KO_TO_EN,
  STEM_NAMES as CANON_STEM_NAMES,
  BRANCH_NAMES as CANON_BRANCH_NAMES,
  STEM_HANGUL as CANON_STEM_HANGUL,
  BRANCH_HANGUL as CANON_BRANCH_HANGUL,
  ELEMENT_KO_TO_KEY as CANON_ELEMENT_KO_TO_KEY,
  STEM_ELEMENT_KO as CANON_STEM_ELEMENT_KO,
  BRANCH_ELEMENT_KO as CANON_BRANCH_ELEMENT_KO,
  STEM_ELEMENT_KEY as CANON_STEM_ELEMENT_KEY,
  BRANCH_ELEMENT_KEY as CANON_BRANCH_ELEMENT_KEY,
  STEM_TO_ELEMENT,
} from '@/lib/saju/constants'
import {
  STEM_KO,
  BRANCH_KO,
  STEM_KO_TO_HAN as CANON_STEM_KO_TO_HAN,
  BRANCH_KO_TO_HAN as CANON_BRANCH_KO_TO_HAN,
} from '@/lib/saju/ganjiKo'
import * as elementNames from '@/lib/saju/elementNames'
import * as sajuConstants from '@/lib/saju/constants'
import { ELEMENT_LABEL } from '@/lib/report/chartLabels'
import { EL_EN as NATAL_CROSS_EL_EN } from '@/lib/report/natalCrossShared'
import { ELEMENT_EN as CALENDAR_VIEW_ELEMENT_EN } from '@/lib/calendar-view/shared'
import { elLabel } from '@/lib/compatibility/compatChartLabels'
import { ILGAN_ORDER } from '@/lib/saju/ilganCompat'
import { STEM_ORDER, BRANCH_ORDER } from '@/lib/saju/pillar-lookup/constants'
import { HEAVENLY_STEMS, EARTHLY_BRANCHES } from '@/data/yearly-fortune-generator'
import { KO_TO_SAJU_ELEMENT } from '@/lib/saju/elementBridge'
import { normalizeStem, normalizeBranch } from '@/lib/saju/stemBranchUtils'
import { normalizeBranchName as relationsNormalizeBranch } from '@/lib/saju/relations'
import {
  normalizeStemName as jgNormalizeStem,
  toHangulStem as jgToHangul,
} from '@/app/api/saju/services/jijangganFormatter'

// ── 정본에서 파생한 기대값 ──────────────────────────────────────────────────
const STEM_NAMES = STEMS.map((s) => s.name)
const BRANCH_NAMES = BRANCHES.map((b) => b.name)
const STEM_ELEMENT_KO = Object.fromEntries(STEMS.map((s) => [s.name, s.element]))
const BRANCH_ELEMENT_KO = Object.fromEntries(BRANCHES.map((b) => [b.name, b.element]))
const toKey = (ko: string) => ELEMENT_KO_TO_EN[ko].toLowerCase()
const STEM_ELEMENT_KEY = Object.fromEntries(STEMS.map((s) => [s.name, toKey(s.element)]))
const BRANCH_ELEMENT_KEY = Object.fromEntries(BRANCHES.map((b) => [b.name, toKey(b.element)]))
const STEM_HANGUL = STEM_NAMES.map((s) => STEM_KO[s])
const BRANCH_HANGUL = BRANCH_NAMES.map((b) => BRANCH_KO[b])
const ELEMENT_KO_TO_KEY = Object.fromEntries(
  Object.keys(ELEMENT_KO_TO_EN).map((ko) => [ko, toKey(ko)])
)
/** 오행 소문자 키 → 영문 라벨 ('wood' → 'Wood'). */
const ELEMENT_KEY_TO_EN = Object.fromEntries(
  Object.values(ELEMENT_KO_TO_EN).map((en) => [en.toLowerCase(), en])
)
/** 한글 음 → 한자 — 정본 순서 배열을 짝지어 독립 파생(천간 '신'=辛, 지지 '신'=申 은 다른 표). */
const STEM_KO_TO_HAN = Object.fromEntries(STEM_NAMES.map((s, i) => [STEM_HANGUL[i], s]))
const BRANCH_KO_TO_HAN = Object.fromEntries(BRANCH_NAMES.map((b, i) => [BRANCH_HANGUL[i], b]))
/** 양력월 1~12 → 지지(丑…子): 정본 지지 순서를 한 칸 회전. */
const SOLAR_MONTH_BRANCH = [...BRANCH_NAMES.slice(1), BRANCH_NAMES[0]]

// ── 소스 리터럴 파서 ──────────────────────────────────────────────────────
const ROOT = process.cwd()

function readSource(...candidates: string[]): { file: string; text: string } {
  for (const rel of candidates) {
    const abs = path.resolve(ROOT, rel)
    if (fs.existsSync(abs)) return { file: rel, text: fs.readFileSync(abs, 'utf8') }
  }
  throw new Error(`none of these files exist: ${candidates.join(', ')}`)
}

/** `[ ... ]` 또는 `{ ... }` 짝 괄호 끝 인덱스(따옴표 안 괄호는 무시). */
function matchBracket(text: string, open: number): number {
  const pairs: Record<string, string> = { '[': ']', '{': '}' }
  const stack: string[] = [pairs[text[open]]]
  let quote: string | null = null
  for (let i = open + 1; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch
    else if (ch === '[' || ch === '{') stack.push(pairs[ch])
    else if (ch === ']' || ch === '}') {
      if (stack.pop() !== ch) throw new Error(`unbalanced bracket at ${i}`)
      if (stack.length === 0) return i
    }
  }
  throw new Error('unterminated literal')
}

/** `const NAME ... = [ ... ]` / `{ ... }` 리터럴 본문(전부). */
function literalsOf(text: string, name: string): string[] {
  const re = new RegExp(`(?:export\\s+)?const\\s+${name}\\b[^=]*=\\s*([\\[{])`, 'g')
  const out: string[] = []
  for (const m of text.matchAll(re)) {
    const open = (m.index ?? 0) + m[0].length - 1
    out.push(text.slice(open, matchBracket(text, open) + 1))
  }
  return out
}

function oneLiteral(text: string, name: string, file: string): string {
  const all = literalsOf(text, name)
  if (all.length !== 1)
    throw new Error(`${file}: expected one literal for ${name}, got ${all.length}`)
  return all[0]
}

/** 이 파일이 정본 모듈(`from`, 기본 saju/constants)에서 `name` 을 import(또는 재export) 하는가. */
function importsFromCanon(
  file: string,
  text: string,
  name: string,
  from = 'src/lib/saju/constants'
): boolean {
  const target = path.normalize(from)
  const re = /(?:import|export)\s*(?:type\s+)?\{([^}]*)\}\s*from\s*'([^']+)'/g
  for (const m of text.matchAll(re)) {
    const spec = m[2]
    const resolved = spec.startsWith('@/')
      ? path.normalize(path.join('src', spec.slice(2)))
      : spec.startsWith('.')
        ? path.normalize(path.join(path.dirname(file), spec))
        : null
    if (resolved !== target) continue
    const names = m[1].split(',').map((x) =>
      x
        .trim()
        .split(/\s+as\s+/)[0]
        .trim()
    )
    if (names.includes(name)) return true
  }
  return false
}

const parseStringArray = (lit: string) => [...lit.matchAll(/'([^']*)'/g)].map((m) => m[1])

function parseStringRecord(lit: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of lit.matchAll(/([^\s,{}'":]+|'[^']*'|"[^"]*")\s*:\s*'([^']*)'/g)) {
    out[m[1].replace(/^['"]|['"]$/g, '')] = m[2]
  }
  return out
}

// 클라이언트 안전 정본 모듈 — constants 를 클라이언트 번들에 싣지 않으려는 모듈이 여기서 읽는다.
const GANJI_KO = 'src/lib/saju/ganjiKo'
const ELEMENT_NAMES = 'src/lib/saju/elementNames'

// ── 복사본 목록 (plan D8) ─────────────────────────────────────────────────
type Case = {
  files: string[]
  name: string
  kind: 'array' | 'record'
  expected: string[] | Record<string, string>
  /** D8 2단계 후: 리터럴 대신 import 하는 정본 파생 export 이름. */
  via?: string
  /** via 를 가져오는 정본 모듈(확장자 없이). 기본 saju/constants — 클라이언트 모듈은 elementNames · ganjiKo. */
  from?: string
  /** D8 2단계 후: 읽는 곳이 없어 import 없이 지운 복사본. */
  removed?: boolean
  /** 일부러 리터럴로 남긴 복사본(이유). 값은 1단계 방식으로 정본과 비교한다. */
  kept?: string
}

const CASES: Case[] = [
  // 천간 → 오행 (한글 '목')
  {
    files: ['src/lib/calendar-view/toDay.ts'],
    name: 'STEM_TO_ELEMENT',
    kind: 'record',
    expected: STEM_ELEMENT_KO,
    // E17 에서 STEM_ELEMENT_KO 로 바꿨고, D9 에서 읽던 day.jijanggan 페이로드째 지웠다
    removed: true,
  },
  {
    files: ['src/lib/destiny/sajuFacts.ts'],
    name: 'STEM_ELEMENT',
    kind: 'record',
    expected: STEM_ELEMENT_KO,
    via: 'STEM_ELEMENT_KO',
  },
  {
    files: ['src/lib/saju/cycleRelations.ts'],
    name: 'STEM_TO_KO_ELEMENT',
    kind: 'record',
    expected: STEM_ELEMENT_KO,
    via: 'STEM_ELEMENT_KO',
  },
  // 천간 → 오행 (영문 키 'wood')
  {
    files: ['src/lib/report/viralArchetype.ts'],
    name: 'STEM_ELEMENT',
    kind: 'record',
    expected: STEM_ELEMENT_KEY,
    // 홈·Life 클라이언트 번들 모듈 — constants import 시 두 번들 +약 4KB(E17 측정). 리터럴로 두고 값만 잠근다.
    kept: 'client-bundle',
  },
  // 지지 → 오행 (한글)
  {
    files: ['src/lib/destiny/sajuFacts.ts'],
    name: 'BRANCH_ELEMENT',
    kind: 'record',
    expected: BRANCH_ELEMENT_KO,
    via: 'BRANCH_ELEMENT_KO',
  },
  // 지지 → 오행 (영문 키)
  {
    files: ['src/lib/saju/datePillars.ts'],
    name: 'BRANCH_TO_ELEMENT',
    kind: 'record',
    expected: BRANCH_ELEMENT_KEY,
    via: 'BRANCH_ELEMENT_KEY',
  },
  {
    files: ['src/lib/report/natalCrossEvaluators.ts'],
    name: 'BRANCH_TO_ELEMENT',
    kind: 'record',
    expected: BRANCH_ELEMENT_KEY,
    via: 'BRANCH_ELEMENT_KEY',
  },
  {
    files: ['src/lib/compatibility/zodiacCompat.ts'],
    name: 'BRANCH_ELEMENT',
    kind: 'record',
    expected: BRANCH_ELEMENT_KEY,
    via: 'BRANCH_ELEMENT_KEY',
  },
  // 천간·지지 이름 배열
  {
    files: ['src/lib/saju/iljuProfile.ts'],
    name: 'STEMS',
    kind: 'array',
    expected: STEM_NAMES,
    via: 'STEM_NAMES',
  },
  {
    files: ['src/lib/saju/iljuProfile.ts'],
    name: 'BRANCHES',
    kind: 'array',
    expected: BRANCH_NAMES,
    via: 'BRANCH_NAMES',
  },
  {
    files: ['src/components/report/atoms/interpretations.ts'],
    name: 'STEM_CHARS',
    kind: 'array',
    expected: STEM_NAMES,
    via: 'STEM_NAMES',
  },
  {
    files: ['src/components/report/atoms/interpretations.ts'],
    name: 'BRANCH_CHARS',
    kind: 'array',
    expected: BRANCH_NAMES,
    via: 'BRANCH_NAMES',
  },
  {
    files: ['src/lib/compatibility/sajuSynastryData.ts'],
    name: 'STEM_ORDER',
    kind: 'array',
    expected: STEM_NAMES,
    removed: true, // 아무도 읽지 않던 복사본 — 교체 대신 삭제
  },
  // 한글 음 배열
  {
    files: ['src/lib/social/generateDrafts.ts'],
    name: 'STEM_HANGUL',
    kind: 'array',
    expected: STEM_HANGUL,
    via: 'STEM_HANGUL',
  },
  {
    files: ['src/lib/social/generateDrafts.ts'],
    name: 'BRANCH_HANGUL',
    kind: 'array',
    expected: BRANCH_HANGUL,
    via: 'BRANCH_HANGUL',
  },
  // 오행 한글 → 소문자 영문 키 (정본은 'Wood' 대문자 — 표기 두 벌)
  {
    files: ['src/lib/calendar/constants.ts'],
    name: 'ELEMENT_KO_TO_EN',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'STEM_ELEMENT_KEY',
  },
  {
    files: ['src/lib/calendar-engine/extractors/saju-element-balance.ts'],
    name: 'ELEMENT_KO_TO_EN',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
  },
  // 같은 파일들 안의 export 된 복사본 (궁합 STEM_EL/BRANCH_EL, 정본과 같은 'Wood' 표)
  {
    files: ['src/lib/compatibility/sajuSynastryData.ts'],
    name: 'STEM_EL',
    kind: 'record',
    expected: STEM_ELEMENT_KO,
    via: 'STEM_ELEMENT_KO',
  },
  {
    files: ['src/lib/compatibility/sajuSynastryData.ts'],
    name: 'BRANCH_EL',
    kind: 'record',
    expected: BRANCH_ELEMENT_KO,
    via: 'BRANCH_ELEMENT_KO',
  },
  {
    files: ['src/lib/saju/iljuProfile.ts'],
    name: 'ELEMENT_EN',
    kind: 'record',
    expected: ELEMENT_KO_TO_EN,
    via: 'ELEMENT_KO_TO_EN',
  },
  {
    files: ['src/lib/social/generateDrafts.ts'],
    name: 'ELEMENT_EN',
    kind: 'record',
    expected: ELEMENT_KO_TO_EN,
    via: 'ELEMENT_KO_TO_EN',
  },
  // export 된 이름 배열 — 아래 값 비교에 더해, 소스에 리터럴이 없는지도 본다
  {
    files: ['src/lib/saju/ilganCompat.ts'],
    name: 'ILGAN_ORDER',
    kind: 'array',
    expected: STEM_NAMES,
    via: 'STEM_NAMES',
  },
  {
    files: ['src/lib/saju/pillar-lookup/constants.ts'],
    name: 'STEM_ORDER',
    kind: 'array',
    expected: STEM_NAMES,
    via: 'STEM_NAMES',
  },
  {
    files: ['src/data/yearly-fortune-generator.ts'],
    name: 'HEAVENLY_STEMS',
    kind: 'array',
    expected: STEM_NAMES,
    via: 'STEMS',
  },
  {
    files: ['src/data/yearly-fortune-generator.ts'],
    name: 'EARTHLY_BRANCHES',
    kind: 'array',
    expected: BRANCH_NAMES,
    via: 'BRANCHES',
  },
  {
    files: ['src/lib/saju/pillar-lookup/constants.ts'],
    name: 'BRANCH_ORDER',
    kind: 'array',
    expected: BRANCH_NAMES,
    via: 'BRANCH_NAMES',
  },
  // D9 (wave 14) — E17 이 범위 밖이라 남겨 둔 서버 모듈 복사본 4개
  {
    files: ['src/lib/calendar-view/toHourMoon.ts'],
    name: 'BRANCH_HANGUL',
    kind: 'array',
    expected: BRANCH_HANGUL,
    via: 'BRANCH_HANGUL',
  },
  {
    files: ['src/lib/calendar-engine/derivers/lifetimeFlow.ts'],
    name: 'ELEMENT_KO_TO_KEY',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
  },
  {
    files: ['src/lib/saju/tonggeun.ts'],
    name: 'MONTH_ELEMENT_MAP',
    kind: 'record',
    expected: BRANCH_ELEMENT_KO,
    via: 'BRANCH_ELEMENT_KO',
  },
  {
    files: ['src/lib/saju/elementBridge.ts'],
    name: 'KO_TO_SAJU_ELEMENT',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
  },
  // C1 (wave 18, D25) — E17 범위 밖 복사본. 천간 한글 → 한자
  {
    files: ['src/lib/report/crossType.ts'],
    name: 'STEM_KO_TO_HAN',
    kind: 'record',
    expected: STEM_KO_TO_HAN,
    via: 'STEM_KO_TO_HAN',
    from: GANJI_KO, // 홈 · Life 클라이언트 번들 모듈
  },
  {
    files: ['src/lib/report/lifeStrategy.ts'],
    name: 'STEM_KO_TO_HAN',
    kind: 'record',
    expected: STEM_KO_TO_HAN,
    via: 'STEM_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/lib/calendar-view/toUser.ts'],
    name: 'STEM_KO_TO_HAN',
    kind: 'record',
    expected: STEM_KO_TO_HAN,
    via: 'STEM_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/lib/calendar-view/shared.ts'],
    name: 'STEM_KO_TO_HAN',
    kind: 'record',
    expected: STEM_KO_TO_HAN,
    via: 'STEM_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/lib/calendar-view/shared.ts'],
    name: 'BRANCH_KO_TO_HAN',
    kind: 'record',
    expected: BRANCH_KO_TO_HAN,
    via: 'BRANCH_KO_TO_HAN',
    from: GANJI_KO,
  },
  // C3 (wave 19) — D25 목록 밖에 남았던 한글 음 → 한자 복사본
  {
    files: ['src/lib/saju/shinsal.ts'],
    name: 'STEM_KO_TO_HAN',
    kind: 'record',
    expected: STEM_KO_TO_HAN,
    via: 'STEM_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/lib/saju/shinsal.ts'],
    name: 'BRANCH_KO_TO_HAN',
    kind: 'record',
    expected: BRANCH_KO_TO_HAN,
    via: 'BRANCH_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/lib/saju/relations.ts'],
    name: 'BRANCH_KO_TO_HAN',
    kind: 'record',
    expected: BRANCH_KO_TO_HAN,
    via: 'BRANCH_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/lib/saju/stemBranchUtils.ts'],
    name: 'KOREAN_STEM_MAP',
    kind: 'record',
    expected: STEM_KO_TO_HAN,
    via: 'STEM_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/lib/saju/stemBranchUtils.ts'],
    name: 'KOREAN_BRANCH_MAP',
    kind: 'record',
    expected: BRANCH_KO_TO_HAN,
    via: 'BRANCH_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/app/api/saju/services/jijangganFormatter.ts'],
    name: 'HANGUL_TO_HANJA_STEM',
    kind: 'record',
    expected: STEM_KO_TO_HAN,
    via: 'STEM_KO_TO_HAN',
    from: GANJI_KO,
  },
  {
    files: ['src/app/api/saju/services/jijangganFormatter.ts'],
    name: 'HANJA_TO_HANGUL_STEM',
    kind: 'record',
    expected: Object.fromEntries(STEM_NAMES.map((s, i) => [s, STEM_HANGUL[i]])),
    via: 'STEM_KO',
    from: GANJI_KO,
  },
  // 오행 한글 → 영문 라벨 ('Wood')
  {
    files: ['src/lib/calendar-view/shared.ts'],
    name: 'ELEMENT_EN',
    kind: 'record',
    expected: ELEMENT_KO_TO_EN,
    via: 'ELEMENT_KO_TO_EN',
  },
  {
    files: ['src/lib/compatibility/compatChartLabels.ts'],
    name: 'ELEMENT_EN',
    kind: 'record',
    expected: ELEMENT_KO_TO_EN,
    via: 'ELEMENT_KO_TO_EN',
    from: ELEMENT_NAMES, // 궁합 차트 모달(클라이언트)
  },
  // 오행 키 → 영문 라벨 ('wood' → 'Wood')
  {
    files: ['src/lib/compatibility/zodiacCompat.ts'],
    name: 'ELEMENT_EN',
    kind: 'record',
    expected: ELEMENT_KEY_TO_EN,
    via: 'ELEMENT_KEY_TO_EN',
  },
  {
    files: ['src/lib/calendar-engine/derivers/lifetimeFlow.ts'],
    name: 'ELEMENT_EN',
    kind: 'record',
    expected: ELEMENT_KEY_TO_EN,
    via: 'ELEMENT_KEY_TO_EN',
  },
  {
    files: ['src/components/report/integrated/reportThemes.ts'],
    name: 'EL_EN',
    kind: 'record',
    expected: ELEMENT_KEY_TO_EN,
    via: 'ELEMENT_KEY_TO_EN',
    from: ELEMENT_NAMES,
  },
  {
    files: ['src/lib/report/natalCrossShared.ts'],
    name: 'EL_EN',
    kind: 'record',
    expected: ELEMENT_KEY_TO_EN,
    via: 'ELEMENT_KEY_TO_EN',
    from: ELEMENT_NAMES,
  },
  // 오행 한글 → 소문자 키 ('wood')
  {
    files: ['src/lib/report/integratedAdapter.ts'],
    name: 'EL_KO_EN',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
  },
  {
    files: ['src/lib/destiny/counselorContext.ts'],
    name: 'EL2KEY',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
  },
  {
    files: ['src/lib/report/elementCounts.ts'],
    name: 'EL_KEY',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
    from: ELEMENT_NAMES,
  },
  {
    files: ['src/lib/report/local-report-generator.ts'],
    name: 'KO_TO_EN_ELEMENT',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
    from: ELEMENT_NAMES,
  },
  {
    files: ['src/components/report/ChartReading.tsx'],
    name: 'HANJA_EL',
    kind: 'record',
    expected: ELEMENT_KO_TO_KEY,
    via: 'ELEMENT_KO_TO_KEY',
    from: ELEMENT_NAMES,
  },
  {
    files: ['src/components/report/ChartReading.tsx'],
    name: 'EN_EL',
    kind: 'record',
    expected: Object.fromEntries(Object.entries(ELEMENT_KEY_TO_EN).map(([k, en]) => [en, k])),
    via: 'ELEMENT_KEY_TO_EN',
    from: ELEMENT_NAMES,
  },
]

describe('table SSOT — 정본 파생값 자체 점검', () => {
  it('정본 STEMS/BRANCHES 가 10간·12지 고유 이름을 갖는다', () => {
    expect(new Set(STEM_NAMES).size).toBe(10)
    expect(new Set(BRANCH_NAMES).size).toBe(12)
    expect(STEM_NAMES.join('')).toBe('甲乙丙丁戊己庚辛壬癸')
    expect(BRANCH_NAMES.join('')).toBe('子丑寅卯辰巳午未申酉戌亥')
  })

  it('두 오행 표기(Wood / wood)는 대소문자만 다르다', () => {
    expect(Object.values(ELEMENT_KO_TO_KEY).sort()).toEqual(
      ['earth', 'fire', 'metal', 'water', 'wood'].sort()
    )
  })
})

describe('table SSOT — 정본 파생 export (D8 2단계)', () => {
  it('saju/constants 파생 export 가 이 테스트의 독립 파생값과 같다', () => {
    expect(CANON_STEM_NAMES).toEqual(STEM_NAMES)
    expect(CANON_BRANCH_NAMES).toEqual(BRANCH_NAMES)
    expect(CANON_STEM_HANGUL).toEqual(STEM_HANGUL)
    expect(CANON_BRANCH_HANGUL).toEqual(BRANCH_HANGUL)
    expect(CANON_ELEMENT_KO_TO_KEY).toEqual(ELEMENT_KO_TO_KEY)
    expect(CANON_STEM_ELEMENT_KO).toEqual(STEM_ELEMENT_KO)
    expect(CANON_BRANCH_ELEMENT_KO).toEqual(BRANCH_ELEMENT_KO)
    expect(CANON_STEM_ELEMENT_KEY).toEqual(STEM_ELEMENT_KEY)
    expect(CANON_BRANCH_ELEMENT_KEY).toEqual(BRANCH_ELEMENT_KEY)
  })

  it('정본 순서로 읽은 값 — 손으로 적은 기대값과 같다', () => {
    expect(CANON_STEM_HANGUL.join('')).toBe('갑을병정무기경신임계')
    expect(CANON_BRANCH_HANGUL.join('')).toBe('자축인묘진사오미신유술해')
    expect(CANON_STEM_NAMES.map((s) => CANON_STEM_ELEMENT_KO[s]).join('')).toBe(
      '목목화화토토금금수수'
    )
    expect(CANON_BRANCH_NAMES.map((b) => CANON_BRANCH_ELEMENT_KO[b]).join('')).toBe(
      '수토목목토화화토금금토수'
    )
    expect(CANON_STEM_NAMES.map((s) => CANON_STEM_ELEMENT_KEY[s])).toEqual([
      'wood',
      'wood',
      'fire',
      'fire',
      'earth',
      'earth',
      'metal',
      'metal',
      'water',
      'water',
    ])
    expect(CANON_BRANCH_NAMES.map((b) => CANON_BRANCH_ELEMENT_KEY[b])).toEqual([
      'water',
      'earth',
      'wood',
      'wood',
      'earth',
      'fire',
      'fire',
      'earth',
      'metal',
      'metal',
      'earth',
      'water',
    ])
    expect(CANON_ELEMENT_KO_TO_KEY).toEqual({
      목: 'wood',
      화: 'fire',
      토: 'earth',
      금: 'metal',
      수: 'water',
    })
  })

  it('파생 오행 표는 한자 키만 — 한글 키(갑)도 받는 STEM_TO_ELEMENT 와 다른 표', () => {
    expect(Object.keys(CANON_STEM_ELEMENT_KO)).toEqual(STEM_NAMES)
    expect(Object.keys(CANON_BRANCH_ELEMENT_KO)).toEqual(BRANCH_NAMES)
    expect(Object.keys(CANON_STEM_ELEMENT_KEY)).toEqual(STEM_NAMES)
    expect(Object.keys(CANON_BRANCH_ELEMENT_KEY)).toEqual(BRANCH_NAMES)
    expect(CANON_STEM_ELEMENT_KO['갑']).toBeUndefined()
    expect(STEM_TO_ELEMENT['갑']).toBe('목')
  })
})

describe('table SSOT — 소스 지역 복사본이 정본과 같다 (D8 1·2단계)', () => {
  for (const c of CASES) {
    const after = c.via ? ` → ${c.via}` : c.removed ? ' (삭제)' : c.kept ? ` (유지: ${c.kept})` : ''
    it(`${c.files[c.files.length - 1]} ${c.name}${after}`, () => {
      const { file, text } = readSource(...c.files)
      if (c.removed) {
        expect(literalsOf(text, c.name), `${file} ${c.name} 리터럴이 남아 있음`).toEqual([])
        expect(new RegExp(`\\b${c.name}\\b`).test(text), `${file} 가 아직 ${c.name} 를 읽음`).toBe(
          false
        )
        return
      }
      if (c.via) {
        // 교체 후: 문자열 리터럴 복사본이 없고(정본 값을 펼친 파생 객체는 괜찮다), 정본 파생
        // export 를 정본 모듈에서 가져온다.
        const copies = literalsOf(text, c.name).filter((lit) =>
          c.kind === 'array'
            ? parseStringArray(lit).length > 0
            : Object.keys(parseStringRecord(lit)).length > 0
        )
        expect(copies, `${file} ${c.name} 리터럴이 남아 있음`).toEqual([])
        const from = c.from ?? 'src/lib/saju/constants'
        expect(
          importsFromCanon(file, text, c.via, from),
          `${file} 는 ${c.via} 를 ${from} 에서 import 해야 한다`
        ).toBe(true)
        return
      }
      const lit = oneLiteral(text, c.name, file)
      if (c.kind === 'array') {
        expect(parseStringArray(lit), `${file} ${c.name}`).toEqual(c.expected)
      } else {
        expect(parseStringRecord(lit), `${file} ${c.name}`).toEqual(c.expected)
      }
    })
  }

  it('D8 2단계 완료 — 목록의 복사본이 전부 정본 import 로 바뀌었거나 지워졌다', () => {
    const pending = CASES.filter((c) => !c.via && !c.removed && !c.kept).map(
      (c) => `${c.files[c.files.length - 1]} ${c.name}`
    )
    expect(pending).toEqual([])
  })

  it('saju.ts / unse.ts G_BRANCH (양력월 → 지지) 는 정본 지지 순서의 1칸 회전', () => {
    for (const rel of ['src/lib/saju/saju.ts', 'src/lib/saju/unse.ts']) {
      const { text } = readSource(rel)
      const lits = literalsOf(text, 'G_BRANCH')
      expect(lits.length, `${rel} G_BRANCH count`).toBeGreaterThan(0)
      for (const lit of lits) expect(parseStringArray(lit), rel).toEqual(SOLAR_MONTH_BRANCH)
    }
  })
})

describe('table SSOT — 클라이언트 안전 정본 (C1 · D25)', () => {
  it('saju/constants 는 elementNames 의 오행 이름 표를 같은 객체로 재export 한다', () => {
    expect(sajuConstants.ELEMENT_KO_TO_EN).toBe(elementNames.ELEMENT_KO_TO_EN)
    expect(sajuConstants.ELEMENT_KO_TO_KEY).toBe(elementNames.ELEMENT_KO_TO_KEY)
    expect(sajuConstants.ELEMENT_KEY_TO_EN).toBe(elementNames.ELEMENT_KEY_TO_EN)
  })

  it('ELEMENT_KEY_TO_EN 은 정본 ELEMENT_KO_TO_EN 의 소문자 키 표기', () => {
    expect(elementNames.ELEMENT_KEY_TO_EN).toEqual(ELEMENT_KEY_TO_EN)
    expect(elementNames.ELEMENT_KEY_TO_EN).toEqual({
      wood: 'Wood',
      fire: 'Fire',
      earth: 'Earth',
      metal: 'Metal',
      water: 'Water',
    })
  })

  it('ganjiKo STEM_KO_TO_HAN / BRANCH_KO_TO_HAN 은 정본 순서 배열의 역방향', () => {
    expect(CANON_STEM_KO_TO_HAN).toEqual(STEM_KO_TO_HAN)
    expect(CANON_BRANCH_KO_TO_HAN).toEqual(BRANCH_KO_TO_HAN)
    expect(Object.keys(CANON_STEM_KO_TO_HAN).join('')).toBe('갑을병정무기경신임계')
    expect(CANON_STEM_KO_TO_HAN['신']).toBe('辛')
    expect(CANON_BRANCH_KO_TO_HAN['신']).toBe('申')
  })

  it('elementNames · ganjiKo 는 런타임 import 가 없다(클라이언트 번들 안전)', () => {
    for (const rel of ['src/lib/saju/elementNames.ts', 'src/lib/saju/ganjiKo.ts']) {
      const { text } = readSource(rel)
      const runtime = [...text.matchAll(/^import\s+(?!type\b)[^\n]*$/gm)].map((m) => m[0])
      expect(runtime, rel).toEqual([])
    }
  })
})

describe('table SSOT — 정본으로 바꾼 정규화 함수의 출력이 그대로다 (C3)', () => {
  // 바꾸기 전 리터럴 표와 같은 기대값 — 한글 음 → 한자, 한자 → 그대로, 그 밖 → 그대로.
  const stemCases: [string, string][] = [
    ...STEM_NAMES.map((s, i) => [STEM_HANGUL[i], s] as [string, string]),
    ...STEM_NAMES.map((s) => [s, s] as [string, string]),
    ['', ''],
    ['x', 'x'],
    ['자', '자'], // 지지 음은 천간 표에 없다
  ]
  const branchCases: [string, string][] = [
    ...BRANCH_NAMES.map((b, i) => [BRANCH_HANGUL[i], b] as [string, string]),
    ...BRANCH_NAMES.map((b) => [b, b] as [string, string]),
    ['', ''],
    ['갑', '갑'], // 천간 음은 지지 표에 없다
  ]

  it('stemBranchUtils normalizeStem / normalizeBranch (앞뒤 공백도 다듬는다)', () => {
    for (const [input, out] of stemCases) {
      expect(normalizeStem(input)).toBe(out)
      expect(normalizeStem(` ${input} `)).toBe(out)
    }
    for (const [input, out] of branchCases) expect(normalizeBranch(input)).toBe(out)
    expect(normalizeStem('신')).toBe('辛')
    expect(normalizeBranch('신')).toBe('申')
  })

  it('relations normalizeBranchName', () => {
    for (const [input, out] of branchCases) expect(relationsNormalizeBranch(input)).toBe(out)
  })

  it('jijangganFormatter normalizeStemName / toHangulStem', () => {
    for (const [i, s] of STEM_NAMES.entries()) {
      expect(jgNormalizeStem(STEM_HANGUL[i])).toBe(s)
      expect(jgNormalizeStem(s)).toBe(s)
      expect(jgToHangul(s)).toBe(STEM_HANGUL[i])
      expect(jgToHangul(STEM_HANGUL[i])).toBe(STEM_HANGUL[i])
    }
    expect(jgNormalizeStem(undefined)).toBeUndefined()
    expect(jgNormalizeStem('')).toBe('')
    expect(jgNormalizeStem('子')).toBe('子')
    expect(jgToHangul('子')).toBe('子')
  })
})

describe('table SSOT — export 된 복사본이 정본과 같다', () => {
  it('calendar-view/shared ELEMENT_EN · natalCrossShared EL_EN · compatChartLabels elLabel', () => {
    expect(CALENDAR_VIEW_ELEMENT_EN).toEqual(ELEMENT_KO_TO_EN)
    expect(NATAL_CROSS_EL_EN).toEqual(ELEMENT_KEY_TO_EN)
    for (const [ko, en] of Object.entries(ELEMENT_KO_TO_EN)) {
      expect(elLabel(ko, false)).toBe(en)
      expect(elLabel(ko, true)).toBe(ko)
    }
  })

  it('chartLabels ELEMENT_LABEL 의 영문(리터럴로 남은 표)도 정본과 같다', () => {
    expect(Object.fromEntries(Object.entries(ELEMENT_LABEL).map(([k, v]) => [k, v.en]))).toEqual(
      ELEMENT_KEY_TO_EN
    )
  })

  it('elementBridge KO_TO_SAJU_ELEMENT', () => {
    expect(KO_TO_SAJU_ELEMENT).toEqual(ELEMENT_KO_TO_KEY)
  })

  it('ilganCompat ILGAN_ORDER', () => {
    expect([...ILGAN_ORDER]).toEqual(STEM_NAMES)
  })

  it('pillar-lookup STEM_ORDER / BRANCH_ORDER', () => {
    expect(STEM_ORDER).toEqual(STEM_NAMES)
    expect(BRANCH_ORDER).toEqual(BRANCH_NAMES)
  })

  it('yearly-fortune-generator HEAVENLY_STEMS: 순서·한글 음·오행(Wood 표기)·음양', () => {
    expect(HEAVENLY_STEMS.map((s) => s.hanja)).toEqual(STEM_NAMES)
    expect(HEAVENLY_STEMS.map((s) => s.ko)).toEqual(STEM_HANGUL)
    expect(HEAVENLY_STEMS.map((s) => s.element)).toEqual(
      STEMS.map((s) => ELEMENT_KO_TO_EN[s.element])
    )
    expect(HEAVENLY_STEMS.map((s) => s.yin)).toEqual(STEMS.map((s) => s.yin_yang === '음'))
  })

  it('yearly-fortune-generator EARTHLY_BRANCHES: 순서·한글 음', () => {
    expect(EARTHLY_BRANCHES.map((b) => b.hanja)).toEqual(BRANCH_NAMES)
    expect(EARTHLY_BRANCHES.map((b) => b.ko)).toEqual(BRANCH_HANGUL)
  })
})
