// src/lib/tarot/inkDeck/load.ts
//
// 카드 한 장씩, 필요할 때만 불러온다. 카드마다 cards/<id>.ts 파일 하나 — 여기 목록이 없다.
// 못 불러온 카드는 null 이고, 화면은 같은 카드를 미리 찍어 둔 그림(cardPicture)으로 보여 준다.

import { inkIdOf } from './ids'
import type { InkCard, InkCardId } from './types'

const loaded = new Map<InkCardId, Promise<InkCard | null>>()

/** 받다가 끊기면 이만큼 쉬고 한 번 더. 덱 한가운데에 다른 그림이 끼면 이상해 보인다. */
const RETRY_MS = 1200

async function importCard(id: InkCardId): Promise<InkCard | null> {
  for (let tries = 1; ; tries++) {
    try {
      const mod = (await import(`./cards/${id}.ts`)) as { default: InkCard }
      return mod.default
    } catch {
      if (tries === 2) return null
      await new Promise((again) => setTimeout(again, RETRY_MS))
    }
  }
}

export function loadInkCard(id: InkCardId): Promise<InkCard | null> {
  const hit = loaded.get(id)
  if (hit) return hit
  const job = importCard(id)
  loaded.set(id, job)
  // 못 불러온 결과는 기억하지 않는다 — 잠깐 끊긴 것이면 다음에 다시 받는다.
  void job.then((card) => {
    if (!card) loaded.delete(id)
  })
  return job
}

/** 앱 덱 번호(Card.id, 0..77)로. */
export function loadInkCardByNumber(cardId: number): Promise<InkCard | null> {
  const id = inkIdOf(cardId)
  return id ? loadInkCard(id) : Promise.resolve(null)
}
