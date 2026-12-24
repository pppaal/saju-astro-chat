/**
 * 폰에서는 표의 줄을 위아래로 쌓고, 640px부터는 보통 표로 보여 준다. 넓은 표의 오른쪽 칸(금액,
 * 까닭, 단추)이 폰 화면 밖에 숨지 않게 — 꼭 읽거나 눌러야 하는 것이 오른쪽에 있는 표에 쓴다.
 *
 * 폰에서 칸의 자리는 order-* 와 w-full 로 정한다. 폰에는 제목 줄이 없으므로, 숫자나 날짜만 있는
 * 칸은 data-label 에 제목을 적고 `label` 을 붙인다.
 */
export const STACK = {
  table: 'block w-full text-base sm:table',
  head: 'hidden sm:table-header-group',
  body: 'block sm:table-row-group',
  row: 'flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-stone-100 px-4 py-3 last:border-0 sm:table-row sm:p-0',
  label:
    'before:mr-1.5 before:font-sans before:text-stone-500 before:content-[attr(data-label)] sm:before:content-none',
} as const
