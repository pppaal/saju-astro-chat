// What we call ourselves in search results, link previews, page data and llms.txt.
//
// One place, so the name and the sentences can't drift apart. Every sentence has to be true in the
// code: /calendar is free and opens without signing in, and it is worked out from the birth date by
// Korean saju and by Western astrology.
//
// "Destiny Pal" with a space is how people write a name they have only heard. It stands in one plain
// sentence per place. Don't repeat it in every line: that helps nobody and looks like stuffing.

type Pair = Readonly<Record<'en' | 'ko', string>>

export const SITE_NAME = 'DestinyPal'

/** Other ways to write the name. Google wants the same list in the site data and in the company data. */
export const SITE_OTHER_NAMES: readonly string[] = ['Destiny Pal', 'destinypal.com']

/** What the share picture of the main screen says (/og/home). Pages without a picture of their own use it too. */
export const HOME_PICTURE_ALT = `${SITE_NAME}: Korean and Western astrology`

export const HOME_TITLE: Pair = {
  en: 'DestinyPal: Free Calendar of Your Good Days, by Birth Date',
  ko: 'DestinyPal: 생년월일로 보는 좋은 날 달력, 무료',
}

export const HOME_DESCRIPTION: Pair = {
  en: 'Destiny Pal shows your good days and take-it-easy days from your birth date, by Korean saju and Western astrology. Free calendar, no sign-in.',
  ko: 'Destiny Pal은 생년월일로 좋은 날과 쉬어 갈 날을 짚어 드려요. 한국 사주와 서양 점성술로 봐요. 달력은 무료이고 로그인은 필요 없어요.',
}

/** The link to /about under that sentence on the home page. */
export const ABOUT_LINK: Pair = {
  en: 'About DestinyPal',
  ko: 'DestinyPal 소개',
}

/** What DestinyPal is, in one sentence, with the name both ways. People read it on the home page. */
export const COMPANY_DESCRIPTION: Pair = {
  en: 'DestinyPal (also written Destiny Pal) works out your good days and take-it-easy days from your birth date, by Korean saju and Western astrology.',
  ko: 'DestinyPal(Destiny Pal로도 써요)은 생년월일로 좋은 날과 쉬어 갈 날을 찾아 드려요. 한국 사주와 서양 점성술로 봐요.',
}
