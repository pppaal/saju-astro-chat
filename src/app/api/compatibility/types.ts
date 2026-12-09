/**
 * Type definitions for compatibility API
 * Replaces Record<string, unknown> with specific types
 */

export interface TimingData extends Record<string, unknown> {
  score: number
  period: string
  recommendation: string
  favorablePeriods?: Array<{
    startDate: string
    endDate: string
    reason: string
  }>
}

export interface GroupAnalysisData extends Record<string, unknown> {
  groupDynamics: {
    cohesion: number
    conflicts: string[]
    strengths: string[]
  }
  subgroupPatterns: Array<{
    members: number[]
    pattern: string
    compatibility: number
  }>
  recommendations: string[]
}

export interface SynergyBreakdown extends Record<string, unknown> {
  pairwiseScores: Record<string, number>
  elementalBalance: {
    wood: number
    fire: number
    earth: number
    metal: number
    water: number
  }
  energyFlow: string
  warnings: string[]
}

export type Relation =
  | 'lover'
  | 'crush'
  | 'spouse'
  | 'engaged'
  | 'ex'
  | 'family'
  | 'sibling'
  | 'friend'
  | 'colleague'
  | 'business'
  | 'other'

export interface PersonInput {
  name?: string
  date: string // YYYY-MM-DD
  time: string // HH:mm
  gender?: 'male' | 'female' | 'other' | 'prefer_not' | 'M' | 'F' | 'Male' | 'Female'
  city: string
  latitude: number
  longitude: number
  timeZone: string // e.g., Asia/Seoul
  relationToP1?: Relation
  relationNoteToP1?: string
}
