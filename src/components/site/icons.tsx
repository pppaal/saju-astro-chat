/** The seven pen marks the site uses instead of an icon set. They take the colour of the text around them. */
function Mark({ d, width = 24, height = 24 }: { d: string; width?: number; height?: number }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  )
}

export const MenuMark = () => (
  <Mark d="M3.5 7.4c5-.6 11 .5 17-.2M3.4 12.3c6 .4 10-.5 17.2.1M3.6 17c5 .5 11-.4 16.8.2" />
)
export const CloseMark = () => (
  <Mark d="M5.6 5.9c4.1 3.7 8.3 7.9 12.7 12.4M18.5 5.6c-4.3 4-8.4 8.2-12.8 12.7" />
)
export const BackMark = () => <Mark d="M14.8 4.6c-3 2.3-5.3 4.6-7 7.2 1.9 2.8 4.3 5.2 7.2 7.4" />
export const ArrowMark = () => (
  <Mark
    width={24}
    height={12}
    d="M1.5 6.4c7-.7 13 .5 20.4-.3M17.2 1.7c1.3 1.8 2.9 3.2 4.9 4.3-2 1.1-3.5 2.5-4.7 4.4"
  />
)
export const PlusMark = () => <Mark d="M4.3 12.3c5-.5 10 .4 15.5-.2M12.1 4.2c-.4 5 .4 10-.1 15.6" />
export const DownMark = () => <Mark d="M5.1 8.9c2.5 1.9 4.8 4.1 7 6.8 2.1-2.8 4.3-5 6.8-7.1" />
export const CheckMark = () => <Mark d="M4.6 12.7c2 1.5 3.4 3 4.9 5.2 2.7-4.9 5.6-8.6 10-12" />
