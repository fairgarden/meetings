import type { ReactNode } from 'react'
import { InTheRoom } from '@fairgarden/meetings/lib/ui/in-the-room'

/** Nothing around a page here, for what somebody looks at while a meeting is held: on a phone, a laptop, or the screen in the room. Each puts itself in a `Window`, as wide as it needs. */
export default function FillsTheWindow({ children }: { children: ReactNode }) {
  return <InTheRoom>{children}</InTheRoom>
}
