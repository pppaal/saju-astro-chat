/**
 * User Profile Storage Utility
 *
 * Stores and retrieves user birth information across all services.
 * Uses localStorage for persistence and syncs with DB for authenticated users.
 */

import { logger } from '@/lib/logger'

const USER_PROFILE_KEY = 'destinypal_user_profile'

export interface UserProfile {
  birthDate?: string // YYYY-MM-DD format
  birthTime?: string // HH:MM format
  // 출생 시각 미상 명시 플래그 — '00:00'(실제 자정)과 "시간 모름" 구분.
  // undefined = 레거시 항목(소비처가 '00:00'=미상 휴리스틱으로 폴백).
  birthTimeUnknown?: boolean
  birthCity?: string // City name (e.g., "Seoul, KR")
  gender?: 'Male' | 'Female' | 'Other' | 'Prefer not to say'
  name?: string
  timezone?: string // IANA timezone (e.g., "Asia/Seoul")
  latitude?: number
  longitude?: number
  updatedAt?: string // ISO timestamp
}

/**
 * Get stored user profile from localStorage
 */
export function getUserProfile(): UserProfile {
  if (typeof window === 'undefined') {
    return {}
  }

  try {
    const stored = localStorage.getItem(USER_PROFILE_KEY)
    return stored ? JSON.parse(stored) : {}
  } catch {
    return {}
  }
}

/**
 * Save user profile to localStorage (merges with existing)
 */
export function saveUserProfile(profile: Partial<UserProfile>): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    const existing = getUserProfile()
    const updated: UserProfile = {
      ...existing,
      ...profile,
      updatedAt: new Date().toISOString(),
    }
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(updated))
  } catch (error) {
    logger.warn('Failed to save user profile:', error)
  }
}

/**
 * Clear stored user profile
 */
export function clearUserProfile(): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    localStorage.removeItem(USER_PROFILE_KEY)
  } catch {
    // Ignore errors
  }
}
