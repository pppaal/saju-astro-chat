// src/lib/tarot/inkDeck/load.ts
//
// 카드 한 장씩, 필요할 때만 불러온다. 새 카드는 cards/<id>.ts 파일만 더하면 된다 — 여기 목록이 없다.
// 아직 그리지 않은 카드는 null 이고, 화면은 지금 쓰는 그림(getCardPosterPath)으로 보여 준다.

import { inkIdOf } from './ids'
import type { InkCard, InkCardId, InkPrint, InkPrintId } from './types'

const loaded = new Map<InkCardId, Promise<InkCard | null>>()

async function importCard(id: InkCardId): Promise<InkCard | null> {
  try {
    const mod = (await import(`./cards/${id}.ts`)) as { default: InkCard }
    return mod.default
  } catch {
    return null // 파일이 없거나(아직 안 그림) 받다가 끊겼다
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

export async function loadInkPrint(id: InkPrintId): Promise<InkPrint | null> {
  try {
    return ((await import(`./prints/${id}.ts`)) as { default: InkPrint }).default
  } catch {
    return null
  }
}
