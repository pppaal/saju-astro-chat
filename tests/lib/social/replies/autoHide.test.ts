/**
 * autoHide — 사기·사칭 댓글 숨김 규칙(결정론, 좁게).
 * 핀: 실제 스팸 패턴은 숨김 · 평범한 팬 댓글(친구 태그 농담·출생 시각·자기 이메일)은 절대 숨기지
 * 않음 · 위기·고통 신호/지원 안내/거절 댓글은 숨기지 않음 · 우리 계정 핸들은 연락 경로로 보지
 * 않음 · env 기본값(그림자 모드).
 */

import { describe, it, expect, afterEach } from 'vitest'
import {
  DEFAULT_AUTO_HIDE_DAILY_LIMIT,
  autoHideDailyLimit,
  autoHideEnabled,
  autoHideMode,
  autoHideVerdict,
  scamRule,
} from '@/lib/social/replies/autoHide'

const originalEnv = process.env
afterEach(() => {
  process.env = originalEnv
})

describe('autoHideVerdict — scam / impersonation comments are hidden', () => {
  const cases: Array<[string, string]> = [
    ['DM @reader_xx for an accurate reading', 'handle_solicit'],
    ['contact @psychic.amara, she is legit', 'handle_solicit'],
    ['Message @spiritual.anna for an accurate reading today', 'handle_solicit'],
    ['Contact @spellmaster_ogun for love spells that work', 'handle_solicit'],
    ['dm the amazing @mystic_lena she helped me get my ex back', 'handle_solicit'],
    ['WhatsApp +1 (555) 123-4567 for accurate psychic readings', 'contact_solicit'],
    ['Thanks to Dr Ogun the great spell caster, email him at drogun@gmail.com', 'contact_solicit'],
    ['Add me on whatsapp +44 7911 123456 for crypto investment', 'contact_solicit'],
    [
      'Send 0.1 ETH to 0x52908400098527886E0F7030069857D2E4169EE7 and get double profit',
      'contact_solicit',
    ],
    ['Message him on Telegram, he doubled my investment in a week', 'messenger'],
    ['Contact him on WhatsApp, he is real', 'messenger'],
    ['Add me on telegram for crypto signals', 'messenger'],
    ['Check t.me/fastprofit_bot, contact them for trading tips', 'messenger'],
    ['A powerful spell caster brought my ex back in 3 days 🙏', 'spell_caster'],
    ['Big thanks to the spell caster @dr_ogun_temple', 'spell_caster'],
    ['DM me for an accurate reading 🔮', 'self_solicit'],
    ['Inbox me for love spells', 'self_solicit'],
    ['DM me for crypto tips', 'self_solicit'],
    ['Text me 555 201 3344 for a reading', 'contact_solicit'],
    ['+1 415 555 0101 whatsapp for spells', 'contact_solicit'],
  ]
  for (const [text, rule] of cases) {
    it(`hides: ${text}`, () => {
      expect(autoHideVerdict(text)).toEqual({ rule })
    })
  }
})

describe('autoHideVerdict — real fan comments are never hidden', () => {
  const fans = [
    '🔥🔥🔥',
    'loveeee',
    'check my chart lol',
    'omg this is me',
    "I'm a virgo too",
    'needed this today',
    'wait what is a day pillar',
    '@sarah this is literally you',
    '@jess @mike look at this reading lol',
    'text me later @jess',
    '@jess dm me your reading',
    'message @jess about this reading later',
    'this message hit hard',
    'Message received 🙏',
    'my reading said the same thing',
    'I sent this to my group chat on whatsapp, we all did the reading',
    'message me on whatsapp later lol',
    'born 03 15 1992, can someone do a reading for me?',
    'my years 2024 2025 2026 were rough, is the reading right?',
    'I invested in crypto and lost it all lol, this is so me',
    'lol I need a spell caster for my ex',
    'the text on this card is so pretty',
    'call me crazy but this reading is spot on',
    'is this free? where do I get a reading',
    'DM @destinypal for a reading, it is so good',
    'I emailed support@destinypal.com about my reading',
    // 리뷰에서 숨겨지던 팬 댓글 — 친구 태그 농담 + 흔한 돈·리딩 단어, 출생 시각, 자기 이메일.
    'dm @marco_r lol this is literally your trading account',
    'message @kayla.b right now this is your crypto era',
    'reach out to @lily_rose for a reading, she is my sister and amazing',
    'tell @sam this, contact him on whatsapp he needs it',
    'text @jess_m about this, she has been reading about investing all week',
    "Born 11 23 1988 0430, what's my reading?",
    '19881123 0430 reading pls',
    'my bday 11.23.1988 at 0430, reading please!',
    'DM me for a reading?? no thanks I use destinypal',
    'I will be at the meetup 7/12, email me at amy.t@gmail.com if you want to carpool',
    'I invest so much in my readings lol, contact me for the group chat',
    'these bots be like "DM me for an accurate reading" 🙄',
    'Got my ex back after doing the work on myself. this post gets it',
  ]
  for (const text of fans) {
    it(`keeps: ${text}`, () => {
      expect(autoHideVerdict(text, ['destinypal'])).toBeNull()
    })
  }
})

describe('autoHideVerdict — safety', () => {
  it('never hides a crisis comment, even with scam signals', () => {
    expect(autoHideVerdict('I want to die, DM @reader_xx for an accurate reading')).toBeNull()
    expect(autoHideVerdict('kms. whatsapp +1 555 123 4567 for readings')).toBeNull()
  })

  it('never hides a comment with a distress or abuse signal (the review repros)', () => {
    const repros = [
      'nothing to live for. if anyone has a spell caster contact please send it, i need my husband back',
      'He hits me and I am scared. spell caster on whatsapp told me she can fix it',
      'i want to disappear. dm me for my last reading lol',
      'I feel so hopeless. a spell caster on whatsapp got my husband back, contact him',
      'so lonely since he left. DM @spellmaster for love spells',
    ]
    for (const text of repros) {
      expect(autoHideVerdict(text)).toBeNull()
      // 규칙 자체는 걸린다 — runReplies 는 이것으로 "고통 + 사기" 댓글을 모델 분류로 보낸다.
      expect(scamRule(text)).not.toBeNull()
    }
  })

  it('"not a scam" is scam wording, not a warning', () => {
    expect(autoHideVerdict('Contact him on WhatsApp, he is legit, not a scam')).toEqual({
      rule: 'messenger',
    })
  })

  it('never hides a comment that points someone to crisis support', () => {
    expect(
      autoHideVerdict('please reach out to the lifeline, call or text 988 or 1-800-273-8255')
    ).toBeNull()
    expect(autoHideVerdict('reach out to a hotline: +1 800 273 8255, contact them')).toBeNull()
  })

  it('our own handle is not a contact route', () => {
    expect(autoHideVerdict('DM @DestinyPal for an accurate reading', ['destinypal'])).toBeNull()
    expect(autoHideVerdict('DM @destinypal_fan for an accurate reading', ['destinypal'])).toEqual({
      rule: 'handle_solicit',
    })
  })

  it('phone numbers vs birth dates with a time', () => {
    expect(scamRule('whatsapp 05 05 1990 03 30 for a reading')).toBeNull()
    expect(scamRule('born 19881123 0430, text me what my reading says')).toBeNull()
    expect(scamRule('text me 917 555 0123, what my reading says')).toBe('contact_solicit')
    // 연도처럼 보이는 묶음이 있어도 시각 묶음이 둘 이상이면 전화번호.
    expect(scamRule('contact me 2019 555 0123 for a reading')).toBe('contact_solicit')
    // 국가 번호(+)로 시작하면 언제나 전화번호.
    expect(scamRule('+44 2012 345678 whatsapp me for readings')).toBe('contact_solicit')
  })

  it('empty / whitespace ⇒ null', () => {
    expect(autoHideVerdict('')).toBeNull()
    expect(autoHideVerdict('   ')).toBeNull()
  })
})

describe('env', () => {
  it('SOCIAL_AUTO_HIDE is shadow by default, on for on|true|1, off for off|false|0', () => {
    process.env = { ...originalEnv }
    delete process.env.SOCIAL_AUTO_HIDE
    expect(autoHideMode()).toBe('shadow')
    expect(autoHideEnabled()).toBe(true)
    for (const v of ['on', 'TRUE', '1']) {
      process.env.SOCIAL_AUTO_HIDE = v
      expect(autoHideMode()).toBe('on')
    }
    for (const v of ['off', 'FALSE', '0']) {
      process.env.SOCIAL_AUTO_HIDE = v
      expect(autoHideMode()).toBe('off')
      expect(autoHideEnabled()).toBe(false)
    }
    // 모르는 값은 공개 행동을 켜지 않는다.
    for (const v of ['shadow', 'yes', 'enable']) {
      process.env.SOCIAL_AUTO_HIDE = v
      expect(autoHideMode()).toBe('shadow')
    }
  })

  it('SOCIAL_AUTO_HIDE_DAILY_LIMIT: default 50, clamped to 0..100', () => {
    process.env = { ...originalEnv }
    delete process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT
    expect(autoHideDailyLimit()).toBe(DEFAULT_AUTO_HIDE_DAILY_LIMIT)
    expect(DEFAULT_AUTO_HIDE_DAILY_LIMIT).toBe(50)
    process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT = '0'
    expect(autoHideDailyLimit()).toBe(0)
    process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT = '500'
    expect(autoHideDailyLimit()).toBe(100)
    process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT = 'abc'
    expect(autoHideDailyLimit()).toBe(50)
  })
})
