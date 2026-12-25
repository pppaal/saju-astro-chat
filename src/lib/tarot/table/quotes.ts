// src/lib/tarot/table/quotes.ts
//
// 리더는 곧은 따옴표(' ")를 쓰고 우리 화면 글은 둥근 따옴표(‘ ’ “ ”)를 쓴다. 한 화면에 섞이면 특히 큰 제목에서
// 눈에 띈다. 글자 수는 그대로라, 옮겨 적은 말의 자리를 찾는 일(stream.ts)이 어긋나지 않는다.

/** 여는 따옴표가 올 수 있는 자리: 글의 처음, 빈칸, 여는 괄호, 줄표, 다른 여는 따옴표 뒤. */
const OPENS = '(^|[\\s([{“‘—–-])'
/** 앞 글자를 줄여 쓴 말('em, '90s)은 여는 자리에 있어도 닫는 모양이다. */
const CUT_SHORT = /'(?=(?:em|til|cause|twas|tis|bout|round|n|\d0s)\b)/gi

export function curly(text: string): string {
  return text
    .replace(CUT_SHORT, '’')
    .replace(new RegExp(`${OPENS}'(?=\\S)`, 'g'), '$1‘')
    .replace(/'/g, '’')
    .replace(new RegExp(`${OPENS}"(?=\\S)`, 'g'), '$1“')
    .replace(/"/g, '”')
}
