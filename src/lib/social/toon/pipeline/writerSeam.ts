// src/lib/social/toon/pipeline/writerSeam.ts
//
// The door to the writer. Used by make.ts only: every route that reaches this file needs the ephemeris files
// and must be listed in ENGINE_TRACE_ROUTES of next.config.ts (tests/config/engineTraceIncludes.test.ts).

export function loadWriter(): Promise<typeof import('../writer')> {
  return import('../writer')
}
