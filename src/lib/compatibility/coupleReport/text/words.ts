/** Names of signs and planets, and what each planet stands for in plain words. */
import type { Planet, Sign, SkyElement } from '../facts/sky'
import type { Row } from './fill'

export const SIGN_NAME: Readonly<Record<Sign, Row>> = {
  Aries: ['Aries', '양자리'],
  Taurus: ['Taurus', '황소자리'],
  Gemini: ['Gemini', '쌍둥이자리'],
  Cancer: ['Cancer', '게자리'],
  Leo: ['Leo', '사자자리'],
  Virgo: ['Virgo', '처녀자리'],
  Libra: ['Libra', '천칭자리'],
  Scorpio: ['Scorpio', '전갈자리'],
  Sagittarius: ['Sagittarius', '사수자리'],
  Capricorn: ['Capricorn', '염소자리'],
  Aquarius: ['Aquarius', '물병자리'],
  Pisces: ['Pisces', '물고기자리'],
}

export const PLANET_NAME: Readonly<Record<Planet, Row>> = {
  Sun: ['Sun', '태양'],
  Moon: ['Moon', '달'],
  Mercury: ['Mercury', '수성'],
  Venus: ['Venus', '금성'],
  Mars: ['Mars', '화성'],
  Jupiter: ['Jupiter', '목성'],
  Saturn: ['Saturn', '토성'],
}

/** English follows the name after a comma. Korean stands in brackets behind it. */
export const PLANET_GLOSS: Readonly<Record<Exclude<Planet, 'Sun'> | 'attraction' | 'liking', Row>> =
  {
    Moon: ['which stands for mood', '기분'],
    Mercury: ['the planet of messages', '연락의 별'],
    Venus: ['the planet of affection', '애정의 별'],
    Mars: ['the planet of drive', '밀고 나가는 별'],
    Jupiter: ['the planet that lifts things', '북돋는 별'],
    Saturn: ['the planet of staying with it', '끝까지 버티는 별'],
    /** Venus, when it meets the Sun or Mars of a couple. */
    attraction: ['the planet of attraction', '끌리는 마음의 별'],
    /** Venus between friends, in a family and for everybody under 18. */
    liking: ['the planet of what we like', '좋아하는 것의 별'],
  }

/** What the four kinds of signs are like, after "in air signs, the ones that ...". */
export const SKY_ELEMENT: Readonly<Record<SkyElement, { name: Row; gloss: Row }>> = {
  fire: { name: ['fire', '불'], gloss: ['the ones that just go', '일단 가고 보는'] },
  earth: { name: ['earth', '흙'], gloss: ['the ones that keep track', '꼼꼼히 챙기는'] },
  air: { name: ['air', '공기'], gloss: ['the ones that ask', '질문을 좋아하는'] },
  water: { name: ['water', '물'], gloss: ['the ones that notice', '분위기를 알아채는'] },
}
