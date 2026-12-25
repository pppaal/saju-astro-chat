export type ZiweiInputErrorReason =
  | 'date'
  | 'time'
  | 'option'
  | 'birth-year-range'
  | 'lunar-table-range'
  | 'target-before-birth'

/**
 * Input the engine refuses instead of guessing. The message contains "invalid" so the API
 * middleware sorts it as a validation error, the same convention as InvalidLunarDateError.
 */
export class ZiweiInputError extends RangeError {
  readonly reason: ZiweiInputErrorReason

  constructor(reason: ZiweiInputErrorReason, detail: string) {
    super(`invalid zi wei input (${reason}): ${detail}`)
    this.name = 'ZiweiInputError'
    this.reason = reason
  }
}
