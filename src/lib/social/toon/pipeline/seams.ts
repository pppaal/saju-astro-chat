// src/lib/social/toon/pipeline/seams.ts
//
// The doors to the other parts of the comics. They are loaded only when a comic is really made or drawn, so
// the crons and the admin stay light while the comics are off. The writer has its own door (writerSeam.ts):
// it reaches the ephemeris, and only the two routes that make comics may carry that (next.config.ts).

export type { ToonPost } from '../writer'

export function loadStage(): Promise<typeof import('../stage')> {
  return import('../stage')
}

export function loadStarter(): Promise<typeof import('../starter')> {
  return import('../starter')
}
