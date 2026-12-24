import { describe, expect, it } from 'vitest'
import * as api from '@/lib/api'

describe('lib/api', () => {
  it('holds only what a page needs to call our routes', () => {
    // Pages import apiFetch from here. Anything else in this file is loaded by every visitor
    // with it, so server code and checks are imported from their own files.
    expect(Object.keys(api)).toEqual(['apiFetch'])
  })
})
