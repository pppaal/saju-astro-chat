/**
 * EN 달력의 낱말 검사 — 한글 · 한자 · 사주 로마자 · 엔진 숫자(lift 6.2 · 70 of 100).
 *
 * 모델 테스트(vitest, tests/lib/calendar-engine/plain/plainEnglish.real.node.test.ts)와 첫 화면
 * Playwright 스펙(e2e/calendar-plain-words.spec.ts)이 같이 쓴다. Playwright 도 읽어야 해서 import
 * 없는 데이터 모듈이다 — 로마자 목록이 소스 표(TEN_GOD_ROMAN · REL_ROMAN · MARKER · TERM_BY_BRANCH ·
 * 60 간지)를 다 덮는지는 모델 테스트가 확인한다.
 */

export const HANGUL_RE = /[\u1100-\u11ff\u3131-\u318e\uac00-\ud7a3]/
export const HANJA_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/
/** 엔진 숫자 — 'lift 6.2' · 'pulls 3' · '70 of 100'. */
export const ENGINE_NUMBER_RE = /\b(?:lift|pull)s? \d|\b\d{1,3} of 100\b/i

/** 사주 용어 로마자(낱말 단위, 대소문자 무시). 'saju' 는 제품 말이라 뺀다. */
export const ROMANIZED_TERMS: readonly string[] = [
  // 십성
  'bigyeon',
  'geopjae',
  'siksin',
  'sanggwan',
  'pyeonjae',
  'jeongjae',
  'pyeongwan',
  'jeonggwan',
  'pyeonin',
  'jeongin',
  // 합 · 충 · 형 · 파 · 해
  'jiji',
  'cheongan',
  'yukhap',
  'samhap',
  'banhap',
  'wonjin',
  'hyeong',
  // 신살
  'cheoneul',
  'gwiin',
  'amnok',
  'woldeok',
  'cheondeok',
  'munchang',
  'mungok',
  'hakdang',
  'taegeuk',
  'cheonju',
  'geumyeoseong',
  'cheonuiseong',
  'cheonmunseong',
  'geonrok',
  'jewang',
  'jangseong',
  'banan',
  'hwagae',
  'dohwa',
  'hongyeomsal',
  'geopsal',
  'jaesal',
  'cheonsal',
  'wolsal',
  'mangsin',
  'yukhae',
  'hyeonchim',
  'gosin',
  'gwasuk',
  'goegang',
  'yangin',
  'baekho',
  'gongmang',
  'gwimungwan',
  'cheonra',
  'jimang',
  'samjae',
  'yeokma',
  // 일반 용어
  'daeun',
  'seun',
  'wolun',
  'iljin',
  'ilju',
  'ilgan',
  'wolju',
  'yeonju',
  'siju',
  'yongsin',
  'gisin',
  'sipsin',
  'sibsin',
  'sinsal',
  'jijanggan',
  'gyeokguk',
  'manseryeok',
  'unse',
  // 절기(24절기 중 사주 달을 여는 12)
  'ipchun',
  'gyeongchip',
  'cheongmyeong',
  'ipha',
  'mangjong',
  'soseo',
  'ipchu',
  'baengno',
  'hallo',
  'ipdong',
  'daeseol',
  'sohan',
  // 60 간지
  'gapja',
  'eulchuk',
  'byeongin',
  'jeongmyo',
  'mujin',
  'gisa',
  'gyeongo',
  'sinmi',
  'imsin',
  'gyeyu',
  'gapsul',
  'eulhae',
  'byeongja',
  'jeongchuk',
  'muin',
  'gimyo',
  'gyeongjin',
  'sinsa',
  'imo',
  'gyemi',
  'gapsin',
  'eulyu',
  'byeongsul',
  'jeonghae',
  'muja',
  'gichuk',
  'gyeongin',
  'sinmyo',
  'imjin',
  'gyesa',
  'gapo',
  'eulmi',
  'byeongsin',
  'jeongyu',
  'musul',
  'gihae',
  'gyeongja',
  'sinchuk',
  'imin',
  'gyemyo',
  'gapjin',
  'eulsa',
  'byeongo',
  'jeongmi',
  'musin',
  'giyu',
  'gyeongsul',
  'sinhae',
  'imja',
  'gyechuk',
  'gapin',
  'eulmyo',
  'byeongjin',
  'jeongsa',
  'muo',
  'gimi',
  'gyeongsin',
  'sinyu',
  'imsul',
  'gyehae',
]

const ROMAN_RE = new RegExp(`\\b(?:${ROMANIZED_TERMS.join('|')})\\b`, 'gi')

/**
 * 글 한 조각의 걸리는 말 — 한글 · 한자 글자, 로마자 낱말, 엔진 숫자. `allow` 의 낱말은 그 페이지가
 * 뜻을 풀어 쓰는 이름이라 봐준다(예: /2027 의 'Ipchun').
 */
export function jargonHits(text: string, allow: readonly string[] = []): string[] {
  const out: string[] = []
  const hg = text.match(HANGUL_RE)
  if (hg) out.push(`hangul ${hg[0]}`)
  const hj = text.match(HANJA_RE)
  if (hj) out.push(`hanja ${hj[0]}`)
  const ok = new Set(allow.map((a) => a.toLowerCase()))
  for (const m of text.matchAll(ROMAN_RE))
    if (!ok.has(m[0].toLowerCase())) out.push(`romanized ${m[0]}`)
  const n = text.match(ENGINE_NUMBER_RE)
  if (n) out.push(`engine number ${n[0]}`)
  return out
}
