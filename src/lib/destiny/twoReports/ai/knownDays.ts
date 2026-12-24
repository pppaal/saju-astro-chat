/** Days a reader knows without a chart. The text may name one with its name, although no fact does. */
import type { AiLang } from './types'

type Name = Readonly<Partial<Record<AiLang, RegExp>>>

const ALWAYS = /^/
/** The long weekends start before the day that gives them their name. */
const MEMORIAL_WEEKEND = /\bMemorial Day weekend/
const FOURTH = /\bFourth of July|\b4th of July|\bIndependence Day/
const LABOR_WEEKEND = /\bLabor Day weekend/
const THANKSGIVING = /\bThanksgiving\b/
const YEAR_END = /\bChristmas\b|\bNew Year|\bholidays\b/

/** 2027, the only year of the report. By hand: half of them follow a moon or a rule of their own. */
const KNOWN: Readonly<Record<string, Name>> = {
  '01-01': { en: ALWAYS, ko: ALWAYS },
  '01-18': { en: /\bMartin Luther King|\bMLK\b/ },
  '02-04': { ko: /입춘/ },
  '02-06': { en: /\b(?:Lunar|Chinese) New Year/, ko: /설/ },
  '02-07': { en: /\bSeollal\b|\bKorean New Year/, ko: /설/ },
  '02-08': { ko: /설/ },
  '02-09': { ko: /설/ },
  '02-14': { en: /\bValentine/, ko: /[밸발]렌타인/ },
  '02-15': { en: /\bPresidents?['’]? Day/ },
  '03-01': { ko: /삼일절|3[·.]1절/ },
  '03-14': { en: /\bclocks?\b|\bdaylight\b/i, ko: /화이트데이/ },
  '03-17': { en: /\bSt\.? Patrick/ },
  '03-20': { en: /\bspring\b|\bequinox\b/i },
  '03-28': { en: /\bEaster\b/, ko: /부활절/ },
  '04-15': { en: /\b[Tt]ax\b/ },
  '05-05': { ko: /어린이날/ },
  '05-08': { ko: /어버이날/ },
  '05-09': { en: /\bMother['’]?s['’]? Day/ },
  '05-13': { ko: /부처님|석가/ },
  '05-15': { ko: /스승의 ?날/ },
  '05-29': { en: MEMORIAL_WEEKEND },
  '05-30': { en: MEMORIAL_WEEKEND },
  '05-31': { en: /\bMemorial Day/ },
  '06-06': { ko: /현충일/ },
  '06-19': { en: /\bJuneteenth\b/ },
  '06-20': { en: /\bFather['’]?s['’]? Day/ },
  '06-21': { en: /\bsummer\b|\bsolstice\b|\blongest day\b/i, ko: /하지/ },
  '07-03': { en: FOURTH },
  '07-04': { en: ALWAYS },
  '07-05': { en: FOURTH },
  '07-17': { ko: /제헌절/ },
  '08-15': { ko: /광복절/ },
  '09-04': { en: LABOR_WEEKEND },
  '09-05': { en: LABOR_WEEKEND },
  '09-06': { en: /\bLabor Day/ },
  '09-14': { ko: /추석/ },
  '09-15': { en: /\bChuseok\b/, ko: /추석/ },
  '09-16': { ko: /추석/ },
  '10-03': { ko: /개천절/ },
  '10-09': { ko: /한글날/ },
  '10-11': { en: /\bColumbus Day|\bIndigenous Peoples/ },
  '10-31': { en: /\bHalloween\b/, ko: /핼러윈|할로윈/ },
  '11-07': { en: /\bclocks?\b|\bdaylight\b/i },
  '11-11': { en: /\bVeterans?['’]? Day/, ko: /빼빼로/ },
  '11-24': { en: THANKSGIVING },
  '11-25': { en: THANKSGIVING },
  '11-26': { en: /\bThanksgiving\b|\bBlack Friday\b/ },
  '11-27': { en: THANKSGIVING },
  '11-28': { en: THANKSGIVING },
  '12-21': { en: /\bwinter\b|\bsolstice\b|\bshortest day\b/i },
  '12-22': { ko: /동지/ },
  '12-24': { en: ALWAYS, ko: ALWAYS },
  '12-25': { en: ALWAYS, ko: ALWAYS },
  '12-26': { en: YEAR_END },
  '12-30': { en: YEAR_END },
  '12-31': { en: ALWAYS, ko: ALWAYS },
}

/** The sentence calls the day by its name, or the date is its name. */
export const isKnownDay = (date: string, sentence: string, lang: AiLang): boolean =>
  !!KNOWN[date.slice(5)]?.[lang]?.test(sentence)
