import { createChannel } from 'bidc'
import { screenIn, type Screen } from './live/screen-shape.ts'

/**
 * How the screen in the room hears from the page that opened it, with no
 * server between them, so that it changes at once and also where the network is
 * slow. All there is of `bidc` in this app is here.
 *
 * The page that opened it says what is on the screen each time that changes,
 * and every two seconds besides, so that the screen knows it is still there.
 * After five without a word the screen asks the API until it is back.
 *
 * `bidc` takes a port from anybody who hands it one and gives its own to
 * whatever is in the window by then, and waits for an answer for as long as it
 * takes. So each side only ever opens a channel to a window of this very site
 * that it knows, whoever else tries is stopped before `bidc` hears of it, and
 * no answer is waited for longer than a moment.
 */

export const BEAT_MS = 2_000
export const SILENT_AFTER_MS = 5_000
const ANSWER_MS = 1_500
/** How many go unanswered before the other window is taken to be gone. */
const MISSED = 2

/** What is on the screen, and by how much the clock here is ahead of the server's, which both windows have in common. */
export interface Seen {
  screen: Screen
  ahead: number
}

const seenIn = (value: unknown, meeting: string): Seen | undefined => {
  if (typeof value !== 'object' || value === null || !('screen' in value) || !('ahead' in value)) return undefined
  const { ahead } = value
  const screen = screenIn(value.screen, meeting)
  return screen && typeof ahead === 'number' && Number.isFinite(ahead) ? { screen, ahead } : undefined
}

/** The name a meeting's screen is opened by, so that a second press finds the first. */
export const windowNameOf = (meeting: string) => `meetings-screen-${meeting}`

type Channel = ReturnType<typeof createChannel>
type Port = Parameters<typeof createChannel>[0]

/** Another window as `bidc` is given it: what goes there goes to this site or nowhere. A new one each time, for it keeps what it has to one. */
const only = (target: Window): Port => ({ postMessage: (message: unknown, transfer: Transferable[]) => target.postMessage(message, location.origin, transfer) }) as unknown as Port

const known = new Set<MessageEventSource>()
let isGuarded = false
/** Before `bidc` listens at all: a channel is only opened by a window of this site, and one that is expected. */
const guard = () => {
  if (isGuarded) return
  isGuarded = true
  window.addEventListener(
    'message',
    (event) => {
      if ((event.data as { type?: unknown } | null)?.type !== 'bidc-connect') return
      if (event.origin === location.origin && event.source && known.has(event.source)) return
      event.stopImmediatePropagation()
    },
    true
  )
}

/** What the screen says to the page that opened it, for that to open the channel. */
const HELLO = 'meetings-screen'
interface Hello {
  type: typeof HELLO
  meeting: string
  /** Of this loading of the screen's window: another is another channel. */
  loaded: string
}
const isHello = (value: unknown): value is Hello => typeof value === 'object' && value !== null && (value as Hello).type === HELLO && typeof (value as Hello).meeting === 'string' && typeof (value as Hello).loaded === 'string'

const within = <Its>(ms: number, its: Promise<Its>): Promise<Its | undefined> => Promise.race([its, new Promise<undefined>((resolve) => setTimeout(resolve, ms, undefined))])

/**
 * The page that opened a screen, or several: it answers each that says hello,
 * for as long as it is there. `say` is for what is new on it.
 */
export const speakToScreens = (meeting: string): { say: (seen: Seen) => void; stop: () => void } => {
  guard()
  const screens = new Map<MessageEventSource, { channel: Channel; loaded: string; missed: number }>()
  let last: Seen | undefined
  const tell = async (window: MessageEventSource) => {
    const its = screens.get(window)
    if (!its || !last) return
    // What it can't be told is as if it had not answered.
    const answer = await within(ANSWER_MS, its.channel.send<(seen: Seen) => string>(last)).catch(() => undefined)
    its.missed = answer === undefined ? its.missed + 1 : 0
    if (its.missed >= MISSED && screens.get(window) === its) {
      its.channel.cleanup()
      screens.delete(window)
    }
  }
  const everybody = () => [...screens.keys()].forEach((window) => void tell(window))
  const hear = ({ data, origin, source }: MessageEvent<unknown>) => {
    if (origin !== location.origin || !source || !isHello(data) || data.meeting !== meeting) return
    if (screens.get(source)?.loaded === data.loaded) return
    screens.get(source)?.channel.cleanup()
    known.add(source)
    screens.set(source, { channel: createChannel(only(source as Window), meeting), loaded: data.loaded, missed: 0 })
    void tell(source)
  }
  window.addEventListener('message', hear)
  const beat = setInterval(everybody, BEAT_MS)
  return {
    say: (seen) => {
      last = seen
      everybody()
    },
    stop: () => {
      clearInterval(beat)
      window.removeEventListener('message', hear)
      for (const { channel } of screens.values()) channel.cleanup()
      screens.clear()
    },
  }
}

/** Whether what is in the window that opened this one is of this site: it may have gone on to another since. */
const isOurs = (opener: Window): boolean => {
  try {
    return !opener.closed && opener.location.origin === location.origin
  } catch {
    return false
  }
}

/** The screen: what the page that opened it says, for as long as there is one. */
export const hearFromOpener = (meeting: string, hear: (seen: Seen) => void): (() => void) => {
  const opener = window.opener as Window | null
  if (!opener || opener === window) return () => {}
  guard()
  known.add(opener)
  const loaded = `${Date.now()}-${Math.random()}`
  let heard = 0
  let channel: Channel | undefined
  const hello = () => {
    if (Date.now() - heard < SILENT_AFTER_MS || !isOurs(opener)) return
    if (!channel) {
      channel = createChannel(only(opener), meeting)
      void channel.receive((value: unknown) => {
        const seen = seenIn(value, meeting)
        if (!seen) return 'no'
        heard = Date.now()
        hear(seen)
        return 'yes'
      })
    }
    opener.postMessage({ type: HELLO, meeting, loaded } satisfies Hello, location.origin)
  }
  hello()
  const again = setInterval(hello, BEAT_MS)
  return () => {
    clearInterval(again)
    channel?.cleanup()
  }
}

/** That this device has shown the screen to the room, for so long after it did. */
export const SCREEN_COOKIE = 'fg_meetings_screen'
export const SCREEN_SECONDS = 60 * 60
