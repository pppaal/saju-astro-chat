/**
 * On a slow phone the page can be read and filled in before its scripts are there. React has not
 * heard of those letters and would wipe them with its first change. This hands them over as if they
 * were typed now, so the slashes come, too.
 */
export function takeOverTyped(form: HTMLFormElement): void {
  const write = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  for (const input of form.querySelectorAll('input')) {
    if (input.type === 'radio') {
      if (!input.checked || input.defaultChecked) continue
      input.checked = false
      input.click()
    } else if (input.value !== input.defaultValue) {
      const typed = input.value
      // React notices this one and takes the field for empty ...
      input.value = ''
      // ... but not this one. So the event is news to it.
      write?.call(input, typed)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }
}
