/**
 * autoHide — 사기·사칭 댓글 숨김 규칙(결정론, 좁게).
 * 핀: 실제 스팸 패턴은 숨김 · 평범한 팬 댓글은 절대 숨기지 않음 · 위기/지원 안내는 숨기지 않음 ·
 * 우리 계정 핸들은 연락 경로로 보지 않음 · env 기본값.
 */

import { describe, it, expect, afterEach } from 'vitest'
import {
  DEFAULT_AUTO_HIDE_DAILY_LIMIT,
  autoHideDailyLimit,
  autoHideEnabled,
  autoHideVerdict,
} from '@/lib/social/replies/autoHide'

const originalEnv = process.env
afterEach(() => {
  process.env = originalEnv
})

describe('autoHideVerdict — scam / impersonation comments are hidden', () => {
  const cases: Array<[string, string]> = [
    ['DM @reader_xx for a reading', 'handle_solicit'],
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
  ]
  for (const text of fans) {
    it(`keeps: ${text}`, () => {
      expect(autoHideVerdict(text, ['destinypal'])).toBeNull()
    })
  }
})

describe('autoHideVerdict — safety', () => {
  it('never hides a crisis comment, even with scam signals', () => {
    expect(autoHideVerdict('I want to die, DM @reader_xx for a reading')).toBeNull()
    expect(autoHideVerdict('kms. whatsapp +1 555 123 4567 for readings')).toBeNull()
  })

  it('never hides a comment that points someone to crisis support', () => {
    expect(
      autoHideVerdict('please reach out to the lifeline, call or text 988 or 1-800-273-8255')
    ).toBeNull()
    expect(autoHideVerdict('reach out to a hotline: +1 800 273 8255, contact them')).toBeNull()
  })

  it('our own handle is not a contact route', () => {
    expect(autoHideVerdict('DM @DestinyPal for a reading', ['destinypal'])).toBeNull()
    expect(autoHideVerdict('DM @destinypal_fan for a reading', ['destinypal'])).toEqual({
      rule: 'handle_solicit',
    })
  })

  it('empty / whitespace ⇒ null', () => {
    expect(autoHideVerdict('')).toBeNull()
    expect(autoHideVerdict('   ')).toBeNull()
  })
})

describe('env', () => {
  it('SOCIAL_AUTO_HIDE is on by default, off for off|false|0', () => {
    process.env = { ...originalEnv }
    delete process.env.SOCIAL_AUTO_HIDE
    expect(autoHideEnabled()).toBe(true)
    for (const v of ['off', 'FALSE', '0']) {
      process.env.SOCIAL_AUTO_HIDE = v
      expect(autoHideEnabled()).toBe(false)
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
