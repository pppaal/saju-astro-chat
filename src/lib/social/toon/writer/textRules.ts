// src/lib/social/toon/writer/textRules.ts
//
// What may never stand in a comic or under it, checked in code: the public text rules of the whole social
// part (publicTextRules.ts) plus the rules of the comics themselves, plus facts that must agree with our
// tables. The instruction says the same in words; this file decides.

import {
  HANGUL_RE,
  PERSONAL_PREDICTION_RE,
  URL_OR_DOMAIN_RE,
  bannedHits,
  copySafetyHits,
} from '../../publicTextRules'
import { TOON_ANIMALS } from '../types'
import type { ToonAnimal } from '../types'
import {
  OPPOSITES,
  SECRET_FRIENDS,
  SHOWN_AGAIN_DAYS,
  SIGN_NAMES,
  TEAMS,
  addDays,
  animalInCharge,
  animalOfYear,
  mercuryDates,
  moonStays,
  toonBrief,
} from './brief'
import type { ToonSeries } from '../types'

const RULES: ReadonlyArray<{ name: string; re: RegExp }> = [
  {
    name: 'stars_talk',
    re: /\bwritten in the (?:stars|sky)\b|\bthe stars (?:say|said|want|know|have|are|told|align\w*)\b|\b(?:the )?universe\b|\balign(?:s|ed|ment)?\b|\bcosmic\b|\bcosmos\b/i,
  },
  {
    name: 'mystic_word',
    re: /\bvib(?:e|es|ing|ey)\b|\benerg(?:y|ies|etic)\b|\bjourneys?\b|\bdestin(?:y|ies|ed)\b|\bfated?\b|\bkarma\b|\bmanifest(?:ing|ed|s)?\b/i,
  },
  {
    name: 'sign_pun',
    re: /\b(?:it['’]?s|that['’]?s|is|was|as|a|another|every|not|need(?:ed)?|good|bad|clear|warning|sure|obvious) (?:an? )?(?:good |bad |clear |big |warning |sure )?signs?\b(?! (?:language|on|at|says?|saying|reads|that says|that reads|up|over|in)\b)|\bsigns? (?:of the times|from (?:above|the))\b/i,
  },
  {
    name: 'stale_joke',
    re: /\b(?:lol|lmao|rofl|smh|fml|i can['’]?t even|living rent free|no thoughts|it['’]?s giving|slay|unhinged|besties?|that moment when|adulting|plot twist|main character|touch grass|understood the assignment|chef['’]?s kiss|we listen and we don['’]?t judge|without telling me)(?:\b|$)|^when you\b|^\s*(?:me|also me|nobody|no one|literally nobody):/i,
  },
  {
    name: 'bait',
    re: /\btag (?:a|your|someone|somebody|the)\b|\bcomment (?:below|down|if|with|your|yours|a|an|the|and|to)\b|\bfollow (?:us|me|for|along)\b|\blink in bio\b|\bdouble tap\b|\bshare this\b|\bswipe up\b/i,
  },
  {
    name: 'bait',
    re: /\b(?:like|save|share|follow|comment)(?:,| and| &| \+| or) (?:like|save|share|follow|comment|subscribe)\b(?! (?:the|a|my|his|her|their|our|some|one|it|them)\b)|\b(?:like|share|save|comment|repost) (?:this |it )?if (?:this|you|your)\b/i,
  },
  {
    name: 'promise',
    re: /\bguarante\w*\b|\bsoul ?-?mates?\b|\byour ex (?:comes|is coming|will|texts|calls|returns)\b/i,
  },
  {
    name: 'price',
    re: /[$€£]\s?\d|\b\d+(?:\.\d+)? ?(?:dollars?|bucks|cents|usd)\b/i,
  },
  {
    name: 'swearing',
    re: /\b(?:f+u+c+k\w*|shit\w*|bitch\w*|ass(?:hole)?|damn\w*|goddamn|crap\w*|wtf|bastard|piss\w*|hell)\b/i,
  },
  {
    name: 'sex',
    re: /\b(?:sex\w*|naked|nude|horny|hook(?:ed|ing)?[- ]?up|hookups?|booty|boobs?|orgasm|lingerie|kinky?|one[- ]night stand|strip(?:per|tease))\b/i,
  },
  {
    name: 'body',
    re: /\b(?:fat|fatter|skinny|chubby|obese|overweight|diets?|dieting|calories|lose weight|gain(?:ed)? weight|weight loss|ugly|bald|wrinkles?|flabby|belly fat)\b/i,
  },
  {
    name: 'illness',
    re: /\b(?:depress(?:ed|ion|ing)|anxiety|panic attacks?|adhd|ocd|autis\w*|bipolar|insomnia|trauma\w*|therap(?:y|ist|ists)|diagnos\w*|pregnan\w*|disorder|hospital|surgery|medication|covid|virus|dementia|alzheimer\w*|suicid\w*)\b/i,
  },
  {
    name: 'alcohol_drugs',
    re: /\b(?:beers?|wines?|vodka|tequila|whisk(?:e)?y|gin|rum|cocktails?|margaritas?|champagne|prosecco|drunk|tipsy|hungover|hangover|booze|weed|marijuana|cannabis|cocaine|stoned|vap(?:e|es|ing)|cigarettes?|cigars?|smok(?:e|es|ing) (?:a|weed|break)|tobacco|edibles?)\b/i,
  },
  {
    name: 'violence',
    re: /\b(?:kill(?:s|ed|er|ing)?|murder\w*|stab\w*|shoot(?:ing|er)?|shot (?:him|her|them|at)|guns?|bombs?|blood\w*|corpse|strangle\w*|knife|knives|behead\w*|torture\w*|terrorist\w*|war)\b/i,
  },
  {
    name: 'death_of_people',
    re: /\b(?:he|she|they|you|we|mom|dad|grandma|grandpa|somebody|someone|everybody|everyone|people|who) (?:(?:will|would|might|could|is going to|are going to|have|has|had|just) )?(?:dies?|died|dead|dying)\b|\bfunerals?\b|\bcoffins?\b/i,
  },
  {
    name: 'self_harm',
    re: /\b(?:want(?:ed)? to die|wanna die|die alone|hang (?:yourself|myself|himself|herself)|jump off (?:a|the) (?:roof|bridge|building)|end it all)\b/i,
  },
  {
    name: 'insult',
    re: /\b(?:idiots?|morons?|retard(?:s|ed)?|psychos?|sluts?|whores?|losers?|bimbos?|crackheads?)\b|\b(?:old people|boomers|millennials|gen z|blondes?|(?:all )?(?:men|women|girls|boys)) (?:are|is|can['’]?t|cannot|never|always|should)\b/i,
  },
  {
    name: 'faith_politics',
    re: /\b(?:god|jesus|christ|church|mosque|synagogue|temple|bible|quran|allah|buddha|pray(?:s|ed|ing|ers?)?|amen|preach|satan\w*|sinners?|republicans?|democrats?|president|congress|election|vot(?:e|ed) for|immigra\w*|liberals?|conservatives?)\b/i,
  },
  {
    name: 'nation',
    re: /\b(?:chinese|japanese|russians?|mexicans?|indians?|germans?|french|italians?|british|arabs?|jew(?:s|ish)?|muslims?|africans?|europeans?)\b(?! (?:food|takeout|restaurant|zodiac|new year|calendar|fry|fries|toast|press)\b)/i,
  },
  {
    name: 'money_trouble',
    re: /\b(?:i['’]?m|you['’]?re|so|we['’]?re|dead|flat) broke\b|\b(?:in debt|debts?|bankrupt\w*|evict\w*|overdraft|foreclos\w*|unpaid bills?|can['’]?t (?:afford|pay)|laid off|layoffs?|homeless|poor people)\b|\b(?:lose|loses|losing|lost) (?:all )?(?:(?:your|my|his|her|their|our|some|a lot of) )?(?:money|savings|house|job)\b/i,
  },
  {
    name: 'insult',
    re: /\b(?:aries|taurus(?:es)?|geminis?|cancers?|leos?|virgos?|libras?|scorpios?|sagittarius(?:es)?|capricorns?|aquarius(?:es)?|aquarians?|pisces|rats|oxen|tigers|rabbits|dragons|snakes|horses|goats|monkeys|roosters|dogs|pigs) (?:people )?(?:are|is) (?:(?:so|all|just|always|really|such) )?(?:stupid|dumb|ugly|crazy|insane|evil|toxic|boring|cheap|fake|selfish|liars?|cheaters?|trash|the worst)\b/i,
  },
  {
    name: 'brand',
    re: /\b(?:tinder|bumble|netflix|hulu|disney|starbucks|uber|lyft|doordash|amazon|ikea|costco|walmart|trader joe['’]?s|instagram|tiktok|facebook|whatsapp|snapchat|twitter|youtube|spotify|iphones?|android|google\w*|venmo|paypal|chatgpt|alexa|siri|duolingo|airbnb|etsy|ebay|pinterest|reddit|linkedin|microsoft|excel|powerpoint|photoshop|fitbit|roomba|lego|monopoly|jenga|nutella|oreos?|doritos|coca[- ]cola|coke|pepsi|mcdonald['’]?s|taylor swift|beyonc[eé]|kardashians?|taco bell|chipotle)\b/i,
  },
  {
    name: 'brand',
    re: /\b(?:Hinge|Zoom|Slack|Target|Apple)\b(?=(?:['’]s)?\s+(?:call|meeting|date|match|run|message|store|app|watch))/,
  },
]

/** Words in a drawing that only a machine writes, or a font cannot draw. */
const ODD_RE = /[^\u0020-\u007e\u00a1-\u00ff]/u

/** Romance or a verdict between two animals. */
const ANIMAL_LOVE_RE =
  /\b(?:dat(?:e|es|ing)|marr(?:y|ies|ied)|love[rd]?s?|lovers?|couples?|soulmates?|crush\w*|boyfriend|girlfriend|husband|wife|compatib\w*|(?:perfect|best|great|good|bad|worst|terrible|awful) match|romance|kiss\w*)\b/i
const ANIMAL_RE = /\b(rat|ox|tiger|rabbit|dragon|snake|horse|goat|monkey|rooster|dog|pig)s?\b/gi
/** Speaks of people who were born in such a year, not of the one Tiger who lives in the house. */
const ABOUT_READERS_RE =
  /\b(?:rats|oxen|tigers|rabbits|dragons|snakes|horses|goats|monkeys|roosters|dogs|pigs)\b|\bborn\b|[- ]years?\b/i

export function animalsIn(text: string): Set<ToonAnimal> {
  return new Set([...text.matchAll(ANIMAL_RE)].map((m) => m[1].toLowerCase() as ToonAnimal))
}

const sentencesOf = (text: string): string[] =>
  text.split(/[.!?\n]+/).filter((s) => s.trim().length > 0)

export interface TextRuleOptions {
  /** the text is drawn inside a comic (several roommates may be in one sentence) */
  drawn?: boolean
  /** a text under a comic: the roommates may annoy each other here too */
  house?: boolean
  onHoliday?: boolean
}

/** Names of the rules a text breaks. */
export function textHits(text: string, opts: TextRuleOptions = {}): string[] {
  const hits = new Set<string>()
  if (HANGUL_RE.test(text)) hits.add('not_english')
  if (/[\u2013\u2014]|\s--\s/.test(text)) hits.add('dash')
  if (/#(?=[A-Za-z])/.test(text)) hits.add('hashtag')
  if (URL_OR_DOMAIN_RE.test(text)) hits.add('address')
  if (opts.drawn && ODD_RE.test(text)) hits.add('odd_character')
  for (const r of RULES) if (r.re.test(text)) hits.add(r.name)
  for (const h of bannedHits(text, { field: opts.drawn === true })) hits.add(`banned:${h}`)
  for (const h of copySafetyHits(text, {
    field: opts.drawn === true,
    onHoliday: opts.onHoliday === true,
  })) {
    // "The Tiger and the Monkey in the same house" is the whole idea of the series, not a couple
    if (h === 'animal_pair' && (opts.drawn || (opts.house && !ABOUT_READERS_RE.test(text)))) {
      continue
    }
    hits.add(`unsafe:${h}`)
  }
  for (const s of sentencesOf(text)) {
    if (animalsIn(s).size >= 2 && ANIMAL_LOVE_RE.test(s)) hits.add('animals_in_love')
  }
  if (!opts.drawn && PERSONAL_PREDICTION_RE.test(text)) hits.add('prediction')
  return [...hits]
}

/* ----------------------------------------------------------------- facts */

const samePair = (list: ReadonlyArray<readonly ToonAnimal[]>, set: ReadonlySet<ToonAnimal>) =>
  list.some((p) => [...set].every((a) => p.includes(a)))

/** Statements about the zodiac that our tables contradict. No date needed. */
export function zodiacMistakes(text: string): string[] {
  const out = new Set<string>()
  const sentences = sentencesOf(text)
  for (const [i, one] of sentences.entries()) {
    // "Born in 1995? You are the Pig.": the year waits for the animal in the next sentence
    const waits = /\b(?:19|20)\d\d\b/.test(one) && animalsIn(one).size === 0
    const s = waits ? `${one} ${sentences[i + 1] ?? ''}` : one
    const animals = animalsIn(s)
    if (animals.size === 2) {
      if (
        /\b(?:exact )?opposites?\b|\bacross from\b|\bclash\w*\b/i.test(s) &&
        !samePair(OPPOSITES, animals)
      ) {
        out.add('wrong_opposites')
      }
      if (
        /\bbest friends?\b/i.test(s) &&
        !samePair(SECRET_FRIENDS, animals) &&
        !samePair(TEAMS, animals)
      ) {
        out.add('wrong_friends')
      }
    }
    if (animals.size === 1) {
      const [animal] = [...animals]
      const years = [...s.matchAll(/\b(19[2-9]\d|20[0-3]\d)\b/g)].map((m) => Number(m[1]))
      const aboutBirth =
        /\bborn\b|\byear of the\b|\b(?:rat|ox|tiger|rabbit|dragon|snake|horse|goat|monkey|rooster|dog|pig)[- ]year\b/i
      if (years.length > 0 && aboutBirth.test(s) && years.some((y) => animalOfYear(y) !== animal)) {
        out.add('wrong_year_animal')
      }
    }
  }
  return [...out]
}

const MONTH_DAY_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? (\d{1,2})(?:st|nd|rd|th)?\b/gi
const SKY_TODAY_RE =
  /\b(?:today|tonight|tomorrow|yesterday|this (?:week|weekend|morning|evening)|right now|currently)\b/i
const SKY_WORD_RE =
  /\b(?:moon|mercury|venus|mars|jupiter|saturn|sun)\b[^.!?]*\b(?:in|enters?|enter(?:s|ed)|moves?|moved|leaves?|full|new|backwards?|retrograde)\b|\b(?:full|new|half) moon\b|\bretrograde\b|\blunar new year\b|\bnew year['’]?s\b/i
const MOON_SIGN_RE = new RegExp(
  `\\bmoon\\b[^.!?]{0,30}\\b(?:in|enters?|into|visits?|reaches|leaves?)\\s+(${SIGN_NAMES.join('|')})\\b`,
  'gi'
)
/** A comic is seen on two days, so it never says which weekday it is. */
const WEEKDAY_NOW_RE =
  /\b(?:it['’]?s|it is|today is|happy|this) (?:a |only |still |just |already |finally )?(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i
const RETRO_CLAIM_RE =
  /\bmercury\b[^.!?]{0,25}\b(?:is|goes|went|still|currently)\b[^.!?]{0,15}\bretrograde\b|\bmercury retrograde (?:is|has|starts|started|began|season)\b/i

/**
 * Statements about the calendar and the sky that are not true for this day (a comic is seen on two days).
 * Drawn words may be wrong on purpose when somebody says them (Max does), so the claim about Mercury is
 * only checked where we speak ourselves.
 */
export function dayMistakes(
  text: string,
  date: string,
  series: ToonSeries,
  opts: { ours?: boolean } = {}
): string[] {
  const out = new Set<string>()
  const months = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
  ]
  const known = new Set(
    [...toonBrief(date, series).matchAll(MONTH_DAY_RE)].map(
      (m) => `${months.indexOf(m[1].slice(0, 3).toLowerCase())}-${Number(m[2])}`
    )
  )
  for (const m of text.matchAll(MONTH_DAY_RE)) {
    if (!known.has(`${months.indexOf(m[1].slice(0, 3).toLowerCase())}-${Number(m[2])}`)) {
      out.add('unknown_date')
    }
  }
  if (opts.ours && WEEKDAY_NOW_RE.test(text)) out.add('weekday')
  if (sentencesOf(text).some((s) => SKY_TODAY_RE.test(s) && SKY_WORD_RE.test(s)))
    out.add('sky_today')
  const signs = [...text.matchAll(MOON_SIGN_RE)].map((m) => m[1].toLowerCase())
  if (signs.length > 0) {
    try {
      const real = new Set(moonStays(date).map((s) => s.sign.toLowerCase()))
      if (signs.some((s) => !real.has(s))) out.add('wrong_moon')
    } catch {
      out.add('wrong_moon')
    }
  }
  if (opts.ours && RETRO_CLAIM_RE.test(text)) {
    let running = false
    try {
      const { now } = mercuryDates(date)
      running = now !== null && now.to >= addDays(date, SHOWN_AGAIN_DAYS)
    } catch {
      running = false
    }
    if (!running) out.add('mercury_is_innocent')
  }
  const boss = animalInCharge(date)
  for (const m of text.matchAll(/\b(?:the )?(\w+) is (?:now )?in charge\b/gi)) {
    const a = m[1].toLowerCase()
    if (
      opts.ours &&
      (TOON_ANIMALS as readonly string[]).includes(a) &&
      a !== boss.animal &&
      a !== boss.next?.animal
    ) {
      out.add('wrong_boss')
    }
  }
  return [...out]
}
