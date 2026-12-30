// Made-up answers of the writer for the tests: they are not used by the product.

export const strip = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  format: 'strip',
  title: 'The thermostat',
  hook: 'WHO TOUCHED IT?',
  panels: [
    {
      scene: 'close',
      ground: 'red',
      actor: { who: 'tiger', face: 'angry', arms: 'point' },
      lines: [{ who: 'tiger', text: 'WHO TOUCHED THE THERMOSTAT?', voice: 'shout' }],
    },
    {
      scene: 'stage',
      ground: 'cream',
      place: 'kitchen',
      actors: [
        { who: 'tiger', face: 'suspicious', arms: 'hold', prop: 'list' },
        { who: 'rabbit', face: 'cry' },
      ],
      lines: [{ who: 'rabbit', text: 'I looked at it. Once.' }],
    },
    {
      scene: 'title',
      ground: 'black',
      big: 'EVERYBODY OUT!',
      actor: { who: 'tiger', face: 'panic' },
    },
    {
      scene: 'close',
      ground: 'pink',
      actor: { who: 'ox', face: 'deadpan', arms: 'hold', prop: 'mug' },
      lines: [{ who: 'ox', text: 'I was cold.' }],
    },
  ],
  fact: 'The rule about the thermostat is rule 12. The Ox wrote it himself, in bold.',
  threads:
    'the tiger held interviews about the thermostat for three hours. the ox watched all of it, in a sweater.',
  ...over,
})

export const spot = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  format: 'spot',
  title: 'The early guest',
  hook: 'ONE HOUR EARLY',
  panel: {
    scene: 'stage',
    ground: 'night',
    place: 'street',
    actors: [
      { who: 'dog', face: 'happy', arms: 'wave' },
      { who: 'goat', face: 'sleepy' },
    ],
    lines: [
      { who: 'dog', text: 'Am I early?' },
      { who: 'goat', text: 'The party is in May.' },
    ],
  },
  fact: 'He brought chairs, in case people get tired of waiting with him.',
  threads: 'my friend came to the party early. the party is next spring. he brought a chair.',
  ...over,
})

/** A second good strip with other people and other words. */
export const otherStrip = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  format: 'strip',
  title: 'The wrong chat',
  hook: 'I SENT IT TO HIM',
  panels: [
    {
      scene: 'close',
      ground: 'night',
      actor: { who: 'monkey', face: 'shock', arms: 'phone' },
      lines: [{ who: 'monkey', text: 'Wrong chat. Wrong chat!' }],
    },
    {
      scene: 'chat',
      ground: 'sand',
      title: 'Tiger',
      me: 'monkey',
      messages: [
        { who: 'monkey', text: 'he snores like a lawnmower' },
        { who: 'tiger', text: 'WHO' },
      ],
    },
    {
      scene: 'close',
      ground: 'green',
      actor: { who: 'snake', face: 'smug' },
      lines: [{ who: 'snake', text: 'Say it was a compliment.' }],
    },
  ],
  fact: 'Lawnmowers start at seven on Sundays. So does he.',
  threads: 'sent a joke about my roommate to my roommate. he answered with one word, in capitals.',
  ...over,
})

export const answer = (...scripts: unknown[]): string => JSON.stringify({ scripts })

export const verdicts = (
  n: number,
  over: Record<string, unknown> = {},
  pick = 1
): Record<string, unknown> => ({
  scores: Array.from({ length: n }, (_, i) => ({
    n: i + 1,
    stop: 7,
    funny: 8,
    clear: 8,
    character: 8,
    laugh: 'I was cold.',
    wrong: '',
    note: 'good ending',
    ...over,
  })),
  pick,
})
