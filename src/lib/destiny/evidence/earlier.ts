import type { SheetLang } from '@/lib/destiny/sheetWords'

type Turn = { role: string; content: unknown }

/** before: 자르기 전의 앞 대화. sent: 모델에게 실제로 가는 앞 대화. */
export const buildEarlierReadings = (
  _before: readonly Turn[],
  _sent: readonly Turn[],
  _lang: SheetLang
): string => ''
