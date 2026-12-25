/**
 * The five drawings of the bands and the worn ink at their right edge. Printed for the colour they stand
 * on, so a new colour needs new files in a new folder (browsers keep them for a year).
 */
export const HOME_ART_FOLDER = '/ink/print/v1'

/** name: [width, height] of the file */
export const HOME_ART = {
  calendar: [546, 600],
  teapot: [377, 320],
  cards: [432, 300],
  goat: [266, 400],
  two: [455, 290],
} as const satisfies Record<string, readonly [number, number]>
