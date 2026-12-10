/**
 * 신년 리포트 공유 — 기존 SharedResult 에 넣을 제목과 설명(“한눈에” 부분만)을 만든다. 순수 함수.
 *
 * 공개 링크라 출생 정보는 절대 넣지 않는다:
 *  - 본문에서 "한눈에" 섹션만 잘라 낸다(다른 섹션의 달별 날짜·대운 나이 등은 빠진다).
 *  - 그 안에서도 생년월일 · 출생 연도 · 출생 시각 · 나이가 보이는 문장은 통째로 뺀다.
 *  - 마크다운 기호를 걷어 공유 페이지(평문 pre-line)에 그대로 보이게 한다.
 */
import { yearReportSections, yearReportTitle } from '@/lib/prompts/yearReportPrompt'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { YEAR_REPORT_TARGET_YEAR } from './config'
import type { YearReportBirthSnapshot } from './input'

type Lang = 'ko' | 'en'

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const norm = (s: string) =>
  s
    .replace(/[*_`#]/g, '')
    .trim()
    .toLowerCase()

/** "## Your 2027 at a glance" 다음부터 다음 ## 직전까지(제목 줄 제외). 없으면 null. */
export function extractGlanceSection(content: string): string | null {
  const titles = new Set(
    yearReportSections()
      .filter((s) => s.id === 'glance')
      .flatMap((s) => [norm(s.en), norm(s.ko)])
  )
  const lines = content.split(/\r?\n/)
  const start = lines.findIndex(
    (l) => /^##\s+/.test(l) && titles.has(norm(l.replace(/^##\s+/, '')))
  )
  if (start < 0) return null
  const out: string[] = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,2}\s+/.test(lines[i])) break
    out.push(lines[i])
  }
  const text = out.join('\n').trim()
  return text || null
}

/** 마크다운 → 평문(목록은 '• '). */
export function markdownToPlain(md: string): string {
  return md
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/^#{1,6}\s+/, '')
        .replace(/^\s*[-*+]\s+/, '• ')
        .replace(/^\s*>\s?/, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .trimEnd()
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 출생 정보가 보이는 패턴들(이 사람의 값 기준). 나이는 대상 연도 기준 두 값(생일 전후). */
function birthPatterns(s: YearReportBirthSnapshot, targetYear: number): RegExp[] {
  const [y, m, d] = s.birthDate.split('-').map(Number)
  const ages = `(${targetYear - y}|${targetYear - y - 1}|${targetYear - y + 1})`
  const pats: RegExp[] = [
    new RegExp(`\\b(age|aged|turn|turns|turning)\\s+${ages}\\b`, 'i'),
    new RegExp(`\\b${ages}(\\s+|-)years?(\\s+|-)old\\b`, 'i'),
    new RegExp(`${ages}\\s*(세|살)`),
    new RegExp(`\\b${y}\\b`),
    new RegExp(s.birthDate),
    new RegExp(`\\b${m}/${d}/(${y}|${String(y).slice(2)})\\b`),
    new RegExp(`\\b${MONTHS_EN[m - 1]}\\s+${d}\\b`, 'i'),
    new RegExp(`\\b${MONTHS_EN[m - 1].slice(0, 3)}\\.?\\s+${d}\\b`, 'i'),
    new RegExp(`${m}월\\s*${d}일`),
  ]
  if (s.birthTime) {
    const { h: hh, m: mm } = parseHourMinute(s.birthTime)
    const h12 = hh % 12 === 0 ? 12 : hh % 12
    const mm2 = String(mm).padStart(2, '0')
    pats.push(new RegExp(`\\b${String(hh).padStart(2, '0')}:${mm2}\\b`))
    pats.push(new RegExp(`\\b${hh}:${mm2}\\b`))
    pats.push(new RegExp(`\\b${h12}:${mm2}\\s*(am|pm|a\\.m\\.|p\\.m\\.)`, 'i'))
  }
  return pats
}

/** 출생 정보가 보이는 문장을 통째로 뺀다. */
export function scrubBirthMentions(
  text: string,
  snapshot: YearReportBirthSnapshot | null,
  targetYear: number = YEAR_REPORT_TARGET_YEAR
): string {
  if (!snapshot) return text
  const pats = birthPatterns(snapshot, targetYear)
  return text
    .split('\n')
    .map((line) => {
      const sentences = line.match(/[^.!?。]+[.!?。]*\s*/g) ?? [line]
      return sentences
        .filter((sen) => !pats.some((p) => p.test(sen)))
        .join('')
        .trimEnd()
    })
    .filter((l, i, arr) => l !== '' || (i > 0 && arr[i - 1] !== ''))
    .join('\n')
    .trim()
}

export interface YearReportSharePayload {
  title: string
  description: string
}

const SHARE_DESCRIPTION_MAX = 1800

/** 완성된 리포트 → 공유 제목·설명. “한눈에” 부분이 없거나 다 지워지면 null(공유하지 않는다). */
export function buildYearReportShare(
  content: string,
  snapshot: YearReportBirthSnapshot | null,
  lang: Lang
): YearReportSharePayload | null {
  const glance = extractGlanceSection(content)
  if (!glance) return null
  const plain = scrubBirthMentions(markdownToPlain(glance), snapshot)
  if (!plain) return null
  const description =
    plain.length > SHARE_DESCRIPTION_MAX
      ? `${plain.slice(0, SHARE_DESCRIPTION_MAX - 1).trimEnd()}…`
      : plain
  return { title: yearReportTitle(lang), description }
}
