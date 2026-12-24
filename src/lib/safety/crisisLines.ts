/**
 * The free phone lines for people in distress that this site names, open day and night: 988 in the US (call or
 * text), 109 in Korea. A small file of its own, so that a text can name the number without loading the word lists of
 * ./crisis.ts. The help answer (crisisMessage) and the chat window name the same two numbers
 * (tests/lib/safety/crisisLines.test.ts).
 */
export const CRISIS_LINE = { us: '988', kr: '109' } as const
