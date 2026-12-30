/**
 * Takes somebody to a box to tick. The design system goes to the first box to
 * type in that something is wrong with, and does so after this: where there is
 * one as well, it is further down, and they are brought back. Once, right
 * after, and not from where they went themselves.
 */
const RIGHT_AFTER_MS = 1000
export const takenTo = (form: HTMLFormElement, box: HTMLElement): (() => void) => {
  const page = form.ownerDocument
  box.focus()
  // What is ticked is drawn beside the box that is sent, and has the focus in its place.
  const there = page.activeElement
  if (!(there instanceof HTMLElement) || !form.contains(there)) return () => undefined
  const over = () => {
    clearTimeout(timer)
    form.removeEventListener('focusin', back, true)
    for (const own of ['pointerdown', 'keydown']) page.removeEventListener(own, over, true)
  }
  const back = ({ target }: FocusEvent) => {
    if (target === there) return
    // It picks what is typed there too, which goes to that box once more.
    queueMicrotask(over)
    there.focus()
  }
  const timer = setTimeout(over, RIGHT_AFTER_MS)
  form.addEventListener('focusin', back, true)
  for (const own of ['pointerdown', 'keydown']) page.addEventListener(own, over, true)
  return over
}
