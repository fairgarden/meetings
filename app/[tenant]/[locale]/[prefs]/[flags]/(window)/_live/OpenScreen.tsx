'use client'

import type { MouseEvent, ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { useHref } from '@fairgarden/meetings/lib/link'
import { windowNameOf } from '@fairgarden/meetings/lib/screen-channel'

/** Opens the screen in a window of its own, or goes to the one that is open already. Where a browser won't open one, it is a page like any other. */
export function OpenScreen({ code, children }: { code: string; children: ReactNode }) {
  const toHref = useHref()
  const path = toHref(`/${code}/screen`)
  const open = (event: MouseEvent) => {
    const opened = window.open(path, windowNameOf(code), 'popup,width=1280,height=720')
    if (!opened) return
    event.preventDefault()
    opened.focus()
  }
  return (
    <Button size="sm" nativeButton={false} render={<a href={path} target={windowNameOf(code)} onClick={open} />}>
      {children}
    </Button>
  )
}
