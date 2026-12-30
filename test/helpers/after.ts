/** What was left for after an answer, which Next would do: done when a test says so. The same for a service told something else, which has every module anew: see `fresh.ts`. */
const left: (() => unknown)[] = ((globalThis as { whatIsLeft?: (() => unknown)[] }).whatIsLeft ??= [])

export const nextServer = async (original: () => Promise<object>) => ({ ...(await original()), after: (what: () => unknown) => void left.push(what) })

export const whatWasLeft = async () => {
  for (const what of left.splice(0)) await what()
}
export const forgetWhatWasLeft = () => void left.splice(0)
