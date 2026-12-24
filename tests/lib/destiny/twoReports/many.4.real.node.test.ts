/**
 * @vitest-environment node
 *
 * Part 4 of 4 of the 320 made-up births in ./many.
 */
import { vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { checkManyBirths } = await import('./many')

describeRealEphemeris('yearly reports of many people, part 4', () => checkManyBirths(4))
