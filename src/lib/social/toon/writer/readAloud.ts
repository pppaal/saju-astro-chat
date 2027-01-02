// src/lib/social/toon/writer/readAloud.ts
//
// A script in words: for the test reader (who must judge it without seeing the drawing), for the repeat
// check and for the description that is read to people who cannot see the picture.

import { TOON_ANIMALS } from '../types'
import type { ToonActor, ToonLine, ToonPanel, ToonScript, ToonTwelveKind, ToonWho } from '../types'
import { TOON_BIBLE, capital } from './bible'
import { MAJOR_CARDS } from './brief'

const FACE_WORDS: Record<ToonActor['face'], string> = {
  calm: 'calm',
  happy: 'happy',
  grin: 'with a big grin',
  smug: 'very pleased with themselves',
  deadpan: 'with a straight face',
  suspicious: 'suspicious',
  worried: 'worried',
  panic: 'in a panic',
  shock: 'shocked',
  cry: 'crying',
  angry: 'angry',
  sleepy: 'half asleep',
  dead_inside: 'staring into nothing',
  love: 'with hearts in the eyes',
}
const ARM_WORDS: Partial<Record<NonNullable<ToonActor['arms']>, string>> = {
  point: 'pointing',
  shrug: 'shrugging',
  hands_up: 'hands in the air',
  facepalm: 'hand on the face',
  crossed: 'arms crossed',
  wave: 'waving',
}
const PROP_WORDS: Record<NonNullable<ToonActor['prop']>, string> = {
  phone: 'a phone',
  mug: 'a mug',
  card: 'a card',
  key: 'a bunch of keys',
  list: 'a list',
  clock: 'a clock',
  calendar: 'a calendar',
  suitcase: 'a suitcase',
  pizza: 'a slice of pizza',
  laptop: 'a laptop',
  pillow: 'a pillow',
  flowers: 'flowers',
  megaphone: 'a megaphone',
  lantern: 'a lantern',
  box: 'a box',
  cake: 'a birthday cake',
  sandwich: 'a sandwich',
  note: 'a sheet of paper',
  medal: 'a gold medal',
  thermostat: 'the thermostat',
  essay: 'a phone with one endless message',
}
const PLACE_WORDS: Partial<Record<NonNullable<ToonPanel['place']>, string>> = {
  bed: 'in bed',
  couch: 'on the couch',
  kitchen: 'in the kitchen',
  office: 'at the office',
  street: 'in the street',
  bus: 'on the bus',
  door: 'at the front door',
  party: 'at a party',
}

const KIND_WORDS: Record<ToonTwelveKind, string> = {
  say: 'Every animal says one line',
  search: 'What each of them types into a search bar',
  text: 'The message each of them sends',
  note: 'A line about each of them',
}

const nameOf = (who: ToonWho): string => capital(TOON_BIBLE[who].name)

function actorWords(a: ToonActor): string {
  const more = [
    FACE_WORDS[a.face].replace(
      'themselves',
      TOON_BIBLE[a.who].they === 'she'
        ? 'herself'
        : TOON_BIBLE[a.who].they === 'he'
          ? 'himself'
          : 'itself'
    ),
    a.prop
      ? `with ${PROP_WORDS[a.prop]}${a.propText ? ` that says "${a.propText}"` : ''}`
      : a.arms
        ? (ARM_WORDS[a.arms] ?? '')
        : '',
  ].filter(Boolean)
  return `${nameOf(a.who)}, ${more.join(', ')}`
}

function lineWords(l: ToonLine): string {
  if (l.who === 'box') return `Caption: "${l.text}"`
  const who = l.who === 'off' ? 'A voice' : nameOf(l.who)
  const how = l.voice && l.voice !== 'say' ? ` (${l.voice}s)` : ''
  return `${who}${how}: "${l.text}"`
}

const andLines = (lines: readonly ToonLine[]): string =>
  lines.length > 0 ? ` ${lines.map(lineWords).join(' ')}` : ' Nobody says a word.'

export function panelWords(p: ToonPanel): string {
  const place = p.place ? (PLACE_WORDS[p.place] ?? '') : ''
  switch (p.scene) {
    case 'stage':
      if (p.photo)
        return `A photo, stamped "${p.photo}": ${p.actors.map(actorWords).join('; ')}${
          place ? `, ${place}` : ''
        }.`
      return `${p.actors.map(actorWords).join('; ')}${place ? `, ${place}` : ''}.${
        p.sfx ? ` Sound: ${p.sfx}.` : ''
      }${andLines(p.lines)}`
    case 'close':
      return `Close-up: ${actorWords(p.actor)}.${andLines(p.lines)}`
    case 'chat':
      return `A phone, chat "${p.title}", the phone of ${TOON_BIBLE[p.me].name}. ${p.messages
        .map((m) => `${nameOf(m.who)}: "${m.text}"`)
        .join(' ')}`
    case 'split':
      return p.halves
        .map(
          (h) =>
            `${h.label}: ${actorWords(h.actor)}${h.line ? `, says "${h.line}"` : ', says nothing'}`
        )
        .join(' | ')
    case 'card':
      return `The tarot card ${MAJOR_CARDS[p.card]?.name ?? p.card}${p.reversed ? ', upside down' : ''}${
        p.actor ? `, and ${actorWords(p.actor)}` : ''
      }.${andLines(p.lines)}`
    case 'title':
      return `Big letters: "${p.big}"${p.sub ? `, small: "${p.sub}"` : ''}${
        p.actor ? ` with ${actorWords(p.actor)}` : ''
      }.`
  }
}

/** The whole comic in words, one line per picture. */
export function readAloud(script: ToonScript): string {
  const cast =
    script.format === 'strip' && script.cover
      ? ` with ${script.cover.actors.map(actorWords).join('; ')}`
      : ''
  const head = `Huge words on the first picture: "${script.hook}"${cast}`
  switch (script.format) {
    case 'strip':
      return [head, ...script.panels.map((p, i) => `Picture ${i + 1}: ${panelWords(p)}`)].join('\n')
    case 'spot':
      return `${head}\nOne picture: ${panelWords(script.panel)}`
    case 'twelve':
      return [
        `${head}${script.allTwelve ? ', and all twelve heads with their birth years' : ''}\nTwo pictures, six animals each. ${KIND_WORDS[script.kind ?? 'say']}:`,
        ...TOON_ANIMALS.map((a) => `${nameOf(a)}: "${script.lines[a].text}"`),
        ...(script.star && script.starLine
          ? [
              `Next picture: ${actorWords({
                who: script.star,
                face: script.starFace ?? script.lines[script.star].face,
              })}: "${script.starLine}"`,
            ]
          : []),
      ].join('\n')
    case 'pick':
      return [
        `${head}\nQuestion: "${script.question}" Three cards face down, then one picture each:`,
        ...script.cards.map(
          (c, i) =>
            `Card ${i + 1}: ${MAJOR_CARDS[c.card]?.name ?? c.card}${c.reversed ? ', upside down' : ''}. ${actorWords(c.actor)}. "${c.answer}"`
        ),
      ].join('\n')
  }
}

function panelTexts(p: ToonPanel): string[] {
  switch (p.scene) {
    case 'stage':
      return [
        ...(p.sfx ? [p.sfx] : []),
        ...(p.photo ? [p.photo] : []),
        ...p.actors.flatMap((a) => (a.propText ? [a.propText] : [])),
        ...p.lines.map((l) => l.text),
      ]
    case 'close':
    case 'card':
      return [...(p.actor?.propText ? [p.actor.propText] : []), ...p.lines.map((l) => l.text)]
    case 'chat':
      return [p.title, ...p.messages.map((m) => m.text)]
    case 'split':
      return p.halves.flatMap((h) => [h.label, ...(h.line ? [h.line] : [])])
    case 'title':
      return [p.big, ...(p.sub ? [p.sub] : [])]
  }
}

/** Every text that is drawn, without the hook, in reading order. */
export function spokenLines(script: ToonScript): string[] {
  switch (script.format) {
    case 'strip':
      return script.panels.flatMap(panelTexts)
    case 'spot':
      return panelTexts(script.panel)
    case 'twelve':
      return [
        ...TOON_ANIMALS.map((a) => script.lines[a].text),
        ...(script.starLine ? [script.starLine] : []),
      ]
    case 'pick':
      return [script.question, ...script.cards.map((c) => c.answer)]
  }
}
