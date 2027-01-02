// AI가 만화 그림을 보고 한 말 (toon/pipeline/look.ts). 소셜 화면과 매출 AI 화면이 같은 말을 쓴다.

import type { ToonView } from '@/lib/social/toon/pipeline/day'
import type { ToonLook, ToonLookFault } from '@/lib/social/types'

/** 본 적이 없는 만화에는 `look` 이 없다. */
export type LookedToon = ToonView & { look?: ToonLook }

const FAULT: Record<ToonLookFault, string> = {
  not_readable: '글자가 잘 안 읽혀요',
  cut_off: '잘리거나 가려진 데가 있어요',
  wrong_figure: '글과 다른 동물이나 카드가 있어요',
  broken_drawing: '얼굴이나 손이 이상해요',
  joke_unclear: '무슨 농담인지 알기 어려워요',
  words_differ: '그림 속 말과 글이 달라요',
  not_allowed: '쓰면 안 되는 말이 있어요',
}

export const faultsText = (look: ToonLook): string =>
  look.faults.map((fault) => FAULT[fault]).join(', ')

/** 사람이 누르지 않았는데 나가는 만화에. */
export const RELEASED = 'AI가 그림을 보고 괜찮아서 올려요.'

/** 만화 아래 한 줄. 누가 이미 답했으면 AI 의 말은 지난 일이라 까닭만 남긴다. */
export function lookLine({ look, state, choice }: LookedToon): string | null {
  if (!look) return null
  if (!look.ok) return `AI가 그림을 봤어요: ${faultsText(look)}.`
  return !choice && (state === 'planned' || state === 'posted')
    ? RELEASED
    : 'AI가 그림을 봤는데 괜찮았어요.'
}

/** 오늘 AI 가 혼자 올린 만화와, 탈이 있어서 안 올린 만화. 같은 만화가 이틀 뒤 스레드에도 있어서 하나씩만 센다. */
export function lookedToons(comics: LookedToon[]): { released: number; refused: LookedToon[] } {
  const looked = comics.filter((c) => c.on === 'instagram' && c.look && !c.choice)
  return {
    released: looked.filter((c) => c.look?.ok && (c.state === 'planned' || c.state === 'posted'))
      .length,
    refused: looked.filter((c) => !c.look?.ok && c.state !== 'posted'),
  }
}
