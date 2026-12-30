/**
 * 상담 자료 한 벌의 꼴과, 두 상담(한 사람 · 두 사람)이 함께 쓰는 첫 줄과 오늘 줄. 표는 rawTables 가 적는다.
 *
 * 두 부분 — birth(태어난 것과 평생의 때)는 오래, today(오늘과 가까운 때)는 하루 저장한다(sheetStore). 질문 · 이름 ·
 * 분에 따라 달라지는 것은 싣지 않는다: 하루 안에서는 글자 하나까지 같아야 제공자 캐시가 산다.
 */
import type { TableName } from '@/lib/destiny/rawTables/manifest'
import type { SheetSource, SheetView } from '@/lib/destiny/sheetRows'
import { clockWords, type SheetLang } from '@/lib/destiny/sheetWords'
import { dayInWords, lastAndNextCivilBirthday } from '@/lib/destiny/fullDate'

/** 두 번 세어도 만들지 못한 표 — 이름과 줄 이름뿐이고 태어난 값은 없다. 'asked' 는 질문이 부른 때의 줄 전부. */
export interface MissingTable {
  table: TableName | 'asked'
  /** 두 사람 표에서 누구의 것인가. */
  who?: 'A' | 'B'
  /** 표의 일부만 없을 때 그 줄들. 없으면 표가 통째로 없다. */
  rows?: string[]
  /** 늘 가는 표가 아니라 질문이 부른 때의 줄이다. */
  asked?: boolean
}

export interface CounselorSheet {
  /** 태어난 것과 평생의 때 — rawBirthStamp 가 같으면 그대로다. */
  birth: string
  /** 오늘과 그 뒤 — 하루 동안 같다. */
  today: string
  /** 생활의 부분마다 골라 둔 사실과 때(mustTell/menu) — 긴 답에만. 오늘 부분과 같이 하루 동안 같다. */
  menu?: string
  unavailable: SheetSource[]
  /** 이번에 없는 표 — 저장소가 잠깐만 두고(sheetStore), 질문 옆의 한 줄이 상담에게 알린다(missingNote). */
  missing?: MissingTable[]
}

const L = (lang: SheetLang, en: string, ko: string) => (lang === 'ko' ? ko : en)

/** 누가 언제 태어났나. 이름과 나이는 턴이 싣는다. */
export function headLine(v: SheetView, lang: SheetLang): string {
  const { sex, birthDate, birthTime, birthTimeUnknown, birthCityUnknown } = v.person
  const who =
    sex === 'female'
      ? L(lang, 'Female', '여자')
      : sex === 'male'
        ? L(lang, 'Male', '남자')
        : L(lang, 'Sex not given', '성별 모름')
  const time = birthTimeUnknown ? L(lang, 'time unknown', '시간 모름') : clockWords(birthTime, lang)
  const city = birthCityUnknown ? L(lang, ', city unknown', ', 태어난 곳 모름') : ''
  const day = dayInWords(birthDate, lang, true)
  return L(lang, `${who}, born ${day}, ${time}${city}.`, `${who}, ${day} 출생, ${time}${city}.`)
}

/** 오늘과 다음 생일. */
export function todayLine(v: SheetView, lang: SheetLang): string {
  const { last, next } = lastAndNextCivilBirthday(v.person.birthDate, v.today)
  const turns = Number(next.slice(0, 4)) - Number(v.person.birthDate.slice(0, 4))
  const birthday = last === v.today ? L(lang, ', their birthday', ', 생일') : ''
  return L(
    lang,
    `Today is ${dayInWords(v.today, lang, true)}${birthday}. Next birthday: ${dayInWords(next, lang, true)}, turning ${turns}.`,
    `오늘은 ${dayInWords(v.today, lang, true)}${birthday}. 다음 생일은 ${dayInWords(next, lang, true)}, 만 ${turns}세가 돼요.`
  )
}
