/**
 * @file Compatibility page lib module index
 *
 * This directory contains supporting modules for the compatibility page:
 * - types.ts: Type definitions
 * - helpers.ts: Utility functions
 */

// Re-export types
export type { SavedPerson, Relation, CityItem, PersonForm } from './types'

// Re-export helpers
export { makeEmptyPerson } from './helpers'

// Recent pair localStorage helpers
export type { RecentPair } from './recentPairs'
export { getRecentPairs, getLatestPair, pushRecentPair } from './recentPairs'
