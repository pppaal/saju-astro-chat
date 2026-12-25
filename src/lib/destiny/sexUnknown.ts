/**
 * 성별을 받지 못한 사람의 데이터 줄 — 두 상담사가 같은 말을 쓴다.
 *
 * 대운은 성별로 도는 방향이 갈리고 배우자 십성은 성별로 정해진다. 계산은 기본값(남자)으로 하되, 그 둘을 사실로
 * 읽지 않게 적는다. who 는 궁합에서 누구인지('A' · 'B'), love 를 끄면(연인으로 읽지 않는 사이) 배우자 십성은
 * 표에 없으므로 말하지 않는다.
 */
export function sexUnknownLine(
  lang: 'ko' | 'en',
  { who = '', love = true }: { who?: string; love?: boolean } = {}
): string {
  if (lang === 'ko')
    return `# ${who ? `${who} ` : ''}성별 미상 — 대운(10년 칸)${love ? '과 배우자 십성은' : '은'} 남자로 놓고 센 것이라 사실로 말하지 않음.`
  return `# ${who ? `${who} sex` : 'Sex'} not given — the ten-year cycles${love ? ' and the partner star' : ''} are counted as for a man, so do not state them as fact.`
}
