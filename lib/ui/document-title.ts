'use client'

import { useEffect } from 'react'

/** What the tab says as long as this is there: of a page that failed, the title it would have had says nothing of that. By a link in the app that title can come after this is there already, so it is looked at for as long. */
export const useDocumentTitle = (title: string): void => {
  useEffect(() => {
    let before = document.title
    const say = () => {
      if (document.title === title) return
      before = document.title
      document.title = title
    }
    say()
    const looks = new MutationObserver(say)
    looks.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => {
      looks.disconnect()
      document.title = before
    }
  }, [title])
}
