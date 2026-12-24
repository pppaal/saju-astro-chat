/**
 * Input rules (zod) for the API routes, one file per topic:
 * - common.ts  : date, time, time zone, place, gender, language, plus
 *                createValidationErrorResponse() for the answer when input is wrong
 * - saju.ts    : saju, astrology, both counselors, city search
 * - tarot.ts   : draw, read, save and change a tarot reading
 * - payment.ts : credit packs, checkout, credit check
 * - user.ts    : profile, saved counselor sessions, push, daily streak, CSP reports
 * - admin.ts   : number of days shown on admin pages
 */

export * from './common'
export * from './saju'
export * from './tarot'
export * from './payment'
export * from './user'
export * from './admin'
