/**
 * 리포트 위에 보여 줄 "나의 네 기둥" 카드 — 엔진 사실에서 그대로(모델 아님). 순수 함수.
 *
 * 리포트 본문은 본명 기둥을 "연주의 개", "일주의 닭"처럼 동물·오행 말로 부른다. 읽는 사람이 그
 * 말이 무엇을 가리키는지 볼 수 있게 같은 말로 네 기둥을 보여 준다(프롬프트 TERMS 와 같은 이름).
 * 시간 미상이면 시주 칸은 '모름'.
 */
import { ELEMENT_KO_TO_EN, STEMS, BRANCHES } from '@/lib/saju/constants'
import type { YearReportFacts } from './facts'

type Lang = 'ko' | 'en'

export interface PillarCardCell {
  key: 'year' | 'month' | 'day' | 'time'
  /** 'Year' / '연주' · 일주는 'Day (you)' / '일주 (나)'. */
  label: string
  /** 'yang Wood · Dog' / '양의 나무 · 개'. 시간 미상 시주면 null. */
  words: string | null
  /** '甲戌' — 작은 장식용(본문에는 쓰지 않는다). */
  hanja: string | null
}

const ANIMAL: Record<string, { ko: string; en: string }> = {
  子: { ko: '쥐', en: 'Rat' },
  丑: { ko: '소', en: 'Ox' },
  寅: { ko: '호랑이', en: 'Tiger' },
  卯: { ko: '토끼', en: 'Rabbit' },
  辰: { ko: '용', en: 'Dragon' },
  巳: { ko: '뱀', en: 'Snake' },
  午: { ko: '말', en: 'Horse' },
  未: { ko: '양', en: 'Goat' },
  申: { ko: '원숭이', en: 'Monkey' },
  酉: { ko: '닭', en: 'Rooster' },
  戌: { ko: '개', en: 'Dog' },
  亥: { ko: '돼지', en: 'Pig' },
}
const ELEM_NATIVE_KO: Record<string, string> = {
  목: '나무',
  화: '불',
  토: '흙',
  금: '쇠',
  수: '물',
}
const LABEL: Record<PillarCardCell['key'], { ko: string; en: string }> = {
  year: { ko: '연주', en: 'Year' },
  month: { ko: '월주', en: 'Month' },
  day: { ko: '일주 (나)', en: 'Day (you)' },
  time: { ko: '시주', en: 'Hour' },
}

function words(stem: string, branch: string, lang: Lang): string | null {
  const s = STEMS.find((x) => x.name === stem)
  const a = ANIMAL[branch]
  if (!s || !a || !BRANCHES.some((b) => b.name === branch)) return null
  if (lang === 'ko') return `${s.yin_yang}의 ${ELEM_NATIVE_KO[s.element] ?? s.element} · ${a.ko}`
  return `${s.yin_yang === '음' ? 'yin' : 'yang'} ${ELEMENT_KO_TO_EN[s.element] ?? s.element} · ${a.en}`
}

export function buildPillarCard(f: YearReportFacts, lang: Lang): PillarCardCell[] {
  const keys: PillarCardCell['key'][] = ['year', 'month', 'day', 'time']
  return keys.map((key) => {
    const p = f.saju.pillars.find((x) => x.key === key)
    return {
      key,
      label: LABEL[key][lang],
      words: p ? words(p.stem, p.branch, lang) : null,
      hanja: p ? `${p.stem}${p.branch}` : null,
    }
  })
}
