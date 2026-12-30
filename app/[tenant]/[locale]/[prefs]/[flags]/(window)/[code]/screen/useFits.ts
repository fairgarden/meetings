import { useLayoutEffect, type RefObject } from 'react'

/** Nothing is made smaller than this part of what it is: what is more than that is cut off. */
const LEAST = 0.6
const STEP = 0.02
/** From this on it is a screen, and not a phone, where everybody can scroll. */
const ON_A_SCREEN = '(min-width: 768px)'

/**
 * Nobody can scroll on the wall. How large each thing is follows from how much
 * of it there is, and is right as the page comes; where that is too large all
 * the same, as with long names or another language, everything is a little
 * smaller until the last line is in the window.
 */
export const useFits = (room: RefObject<HTMLElement | null>, /** What is on it: once that is other, it is looked at anew. */ shown: unknown): void => {
  useLayoutEffect(() => {
    if (!room.current) return
    const page = document.documentElement
    const isScreen = matchMedia(ON_A_SCREEN)
    const fit = () => {
      page.style.removeProperty('--fit')
      if (!isScreen.matches) return
      for (let now = 1 - STEP; now >= LEAST && page.scrollHeight > page.clientHeight; now -= STEP) page.style.setProperty('--fit', now.toFixed(2))
    }
    fit()
    // Its letters can come after it, and the window can be another.
    const watching = new ResizeObserver(fit)
    watching.observe(room.current)
    return () => {
      watching.disconnect()
      page.style.removeProperty('--fit')
    }
  }, [room, shown])
}
