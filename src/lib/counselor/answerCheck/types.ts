/** 답과 자료가 어긋난 곳 하나. */
export type FindingKind =
  | 'no_such_date'
  | 'weekday'
  | 'span_backwards'
  | 'outside_span'
  | 'past_advice'
  | 'good_and_bad'
  | 'year_pair'
  | 'reading'
  | 'no_such_pair'
  | 'pillar'
  | 'day_master'
  | 'element'
  | 'cycle'
  | 'age'
  | 'sign'
  | 'house'
  | 'cusp'
  | 'palace_star'
  | 'palace_pair'
  | 'palace_time'
  | 'return_year'

export interface Finding {
  kind: FindingKind
  /** 답에 적힌 말 그대로. */
  claim: string
  /** 자료가 말하는 것 — 답의 말로. */
  data: string
  /** 답 안의 자리(원래 글자 기준) — [at, end). */
  at: number
  end: number
}

export type AnswerLang = 'ko' | 'en'
