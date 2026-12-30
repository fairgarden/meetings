'use client'

import { createContext, Fragment, startTransition, useActionState, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button, type ButtonProps } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { useToastManager } from '@fairgarden/design/feedback/toast'
import { Form, FormActions } from '@fairgarden/design/forms/form'
import { AlertDialog, AlertDialogActions, AlertDialogBody, AlertDialogCancel, AlertDialogDescription, AlertDialogPopup, AlertDialogTitle } from '@fairgarden/design/overlays/alert-dialog'
import { useText } from '@fairgarden/localization/locale'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { PRESSED, STAYS, typedIn, WHOSE, type Answer, type OnPage, type Refused, type Typed } from '@fairgarden/meetings/lib/kept-form'
import { useHref } from '@fairgarden/meetings/lib/link'
import { inTime, orLate, useInTheRoom, type Late } from './in-the-room'
import { givenBack, keepTyped } from './kept-typed'
import { orUnsent } from './or-unsent'
import { useScripted } from './scripted'
import { takenTo } from './taken-to'
import styles from './page.module.css'

/** What an action on the server takes, once the page has given it what it is about. */
export type Action = (before: Answer, form: FormData) => Promise<Answer>

const TypedContext = createContext<Typed | undefined>(undefined)
/** What was typed into a box before the page was drawn anew, which only one without JavaScript is. */
export const useTyped = (name: string): string[] | undefined => {
  const typed = useContext(TypedContext)
  return typed && (typed[name] ?? [])
}

const WrongContext = createContext<Readonly<Record<string, string>>>({})
/** What the server said is wrong with a box, for one that isn't told of it by its name. */
export const useWrong = (name: string): string | undefined => useContext(WrongContext)[name]

const FirstContext = createContext<string | undefined>(undefined)
/** Whether a box is the first that something is wrong with, on a page that came back from the server with it. The browser goes to that one by itself, so it is in view where there is no script to go there. */
export const useIsFirst = (name: string): true | undefined => useContext(FirstContext) === name || undefined
/** What to go to where the box takes no such word, as the design system has it: all of its field. */
export const GoneTo = ({ name, children }: { name: string; children: ReactNode }) =>
  useIsFirst(name) ? (
    <div className={styles.goneTo} tabIndex={-1} autoFocus>
      {children}
    </div>
  ) : (
    children
  )

/** The button that a form was sent with, for as long as nothing has answered. */
interface PressedNow {
  name: string
  value: string
}
const PressedContext = createContext<PressedNow | undefined>(undefined)
/** Whether that is this one, for a button of several in a form. */
export const useIsPressed = (name: string, value: string): boolean => {
  const pressed = useContext(PressedContext)
  return pressed?.name === name && pressed.value === value
}

/** Why nothing came of it, with what there is to do about it. */
export function Why({ error, says = {}, page, onLeave }: { error: string; says?: Readonly<Record<string, string>>; page: string; /** Before the page is loaded again. */ onLeave?: () => void }) {
  const toHref = useHref()
  if (error === 'long')
    return (
      <Alert
        status="warning"
        statusLabel={<Locale.StatusWarning />}
        title={<Locale.Long />}
        action={
          <Button nativeButton={false} render={<a href={toHref(page)} onClick={onLeave} />}>
            <Locale.LoadAgain />
          </Button>
        }
      >
        {says.long ?? <Locale.LongNote />}
      </Alert>
    )
  // A motion that was being added to an agenda.
  const isMotion = /\/add(\/(?!report|election|amendment)|$)/.test(page)
  const own: Record<Exclude<Refused, 'long'>, ReactNode> = {
    'signed-out': (
      <>
        <Locale.SignedOut />{' '}
        {/* Beside this page, not in its place: what they wrote is on it. */}
        <a href={toHref(`/auth/login?${new URLSearchParams({ returnTo: page })}`)} target="_blank">
          <Locale.SignInNewTab />
        </a>
      </>
    ),
    'someone-else': (
      <>
        <Locale.SomeoneElse />{' '}
        <a href={toHref(page)}>
          <Locale.LoadAgain />
        </a>
      </>
    ),
    gone: <Locale.Gone />,
    'not-yours': <Locale.NotYours />,
    // It is one of a meeting's pages then. What they wrote stays on this one, and what they want can be said where it is held.
    begun: (
      <>
        <Locale.Begun />{' '}
        <a href={toHref(`/${page.split('/')[1]}/live${isMotion ? '/motion' : ''}`)} target="_blank">
          {isMotion ? <Locale.BegunMotion /> : <Locale.BegunGo />}
        </a>
      </>
    ),
    over: <Locale.Over />,
    wrong: <Locale.Wrong />,
    outdated: <Locale.Outdated />,
    'not-sent': <Locale.NotSent />,
    failed: <Locale.Failed />,
  }
  return (
    <Alert status="danger" statusLabel={<Locale.StatusError />} title={<Locale.NotTaken />}>
      {says[error] ?? own[error as Exclude<Refused, 'long'>] ?? own.failed}
    </Alert>
  )
}

/** What a button says that was pressed, until it is answered: “I’m Here…”, in as much room as it had. */
export const Pressed = ({ children }: { children: ReactNode }) => (
  <span>
    {children}
    <span className={styles.more}>…</span>
  </span>
)

/**
 * A form that an action on the server takes. It stays as it was typed whatever
 * comes of that: refused, or never got there; and without JavaScript the page
 * comes back with what was typed. What is wrong with a box is said at the box,
 * and somebody is taken to the first; anything else is said by the button, and
 * without JavaScript they are taken there too.
 * While a meeting is held nobody waits for an answer for ever: see `InTheRoom`.
 */
export function SendForm({
  action,
  on,
  says = {},
  submit,
  sending,
  button = { variant: 'solid', size: 'lg' },
  besides,
  over,
  saved,
  then,
  ask,
  id,
  as = '',
  inline = false,
  under,
  children,
}: {
  action: Action
  on: OnPage
  /** A sentence for each word the action can answer with, besides those every form has. */
  says?: Readonly<Record<string, string>>
  /** On the button; and on it while the form is on its way. Without it the button is elsewhere on the page, and names this form's `id`. */
  submit?: ReactNode
  sending?: ReactNode
  button?: Pick<ButtonProps, 'size' | 'icon' | 'disabled' | 'aria-label'> & { variant?: 'solid' | 'outline' | 'text'; destructive?: boolean; /** What it is sent with, where the form has another. */ name?: string; value?: string }
  /** Before the button: another to press, or the way back. */
  besides?: ReactNode
  /** Read before the button is pressed. */
  over?: ReactNode
  /** What is said once it was taken, where they stay on the page: where that depends on an answer `of` the form, for each. */
  saved?: string | { of: string; says: Readonly<Record<string, string>> }
  /** What else there is to send before they go on. It can say what became of that, in the place of the answer. */
  then?: (answer: Answer) => Promise<Answer>
  /** Asked once more before it goes; with `only`, just where the form has that answer. `submit` is on the button that says yes, where that isn't what the form's own says. Without JavaScript what is over the button has to do. */
  ask?: { title: ReactNode; description: ReactNode; keep: ReactNode; status?: 'warning' | 'danger'; submit?: ReactNode; only?: { name: string; value: string } }
  id?: string
  /** Which of the forms of its page it is, where there are several to type in. */
  as?: string
  /** One touch, with next to nothing to fill in: its buttons are where the text begins, not at the end of a form. In a `row` it is only its button, among others. */
  inline?: boolean | 'row'
  /** After the buttons, for what is seldom filled in. */
  under?: ReactNode
  children?: ReactNode
}) {
  const scripted = useScripted()
  const router = useRouter()
  const toHref = useHref()
  const { add } = useToastManager()
  const isInRoom = useInTheRoom()
  const inside = useRef<HTMLFormElement>(null)
  const kept = `${on.whose} ${on.page} ${as}`
  /** What was sent and not answered, and its number: the same once more is no other press. */
  const unanswered = useRef<{ what: string; press: string | undefined }>(undefined)
  const [late, setLate] = useState<Late<Answer>>()
  /** What there is to say of an answer: here, not once this is drawn anew, as by then the form can be gone, with what it took away. */
  const isTaken = (answer: Answer, form: FormData) => {
    const says = typeof saved === 'object' ? saved.says[String(form.get(saved.of))] : saved
    if (answer.done && says) add({ id: 'saved', status: 'success', title: says })
  }
  const askedInRoom = async (before: Answer, form: FormData): Promise<Answer> => {
    const typed = typedIn(form)
    const what = JSON.stringify(typed)
    // Where a page isn't safe a browser makes up no numbers: then each press is one of its own.
    const press = unanswered.current?.what === what ? unanswered.current.press : crypto.randomUUID?.()
    if (press) form.set(PRESSED, press)
    unanswered.current = { what, press }
    const isAnswered = ({ error }: Answer) => error !== 'long' && error !== 'not-sent' && error !== 'failed'
    const at = Date.now()
    const answer = await inTime<Answer>(
      orUnsent(action, (error, at) => ({ error, at }) as Answer)(before, form),
      () => {
        const answer: Answer = { error: 'long', at }
        setLate({ of: at, before, answer })
        return answer
      },
      (answer) => {
        if (isAnswered(answer)) {
          unanswered.current = undefined
          keepTyped(kept, null)
        }
        isTaken(answer, form)
        setLate({ of: at, before, answer })
      }
    )
    if (isAnswered(answer)) unanswered.current = undefined
    else keepTyped(kept, { typed, press })
    return answer
  }
  const send = async (before: Answer, form: FormData): Promise<Answer> => {
    const answer = await (isInRoom ? askedInRoom : orUnsent(action, (error, at) => ({ error, at }) as Answer))(before, form)
    isTaken(answer, form)
    if (answer.item === undefined || !then) return answer
    const ended = await then(answer)
    if (ended.to !== undefined) router.push(toHref(ended.to))
    return ended
  }
  const [answered, dispatch, pending] = useActionState<Answer, FormData>(scripted ? send : action, {})
  const state = orLate(answered, late)
  // Nobody can press anything in a form that is busy, and by then there is something to press.
  const isLong = state.error === 'long'
  const [came] = useState(state)
  // What was typed before the page was loaded again, since nothing answered.
  const [again, setAgain] = useState<Typed>()
  useEffect(() => {
    const back = isInRoom ? givenBack(kept) : undefined
    if (!back) return
    unanswered.current = { what: JSON.stringify(back.typed), press: back.press }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- It is only in this window, which the server knows nothing of.
    setAgain(back.typed)
  }, [isInRoom, kept])
  const onLeave = () => {
    const typed = inside.current && typedIn(new FormData(inside.current))
    // What is on the button isn't in there: it is no other press for that.
    if (typed && unanswered.current) keepTyped(kept, { typed: { ...(JSON.parse(unanswered.current.what) as Typed), ...typed }, press: unanswered.current.press })
  }
  const pressed = useRef<HTMLButtonElement>(null)
  const [by, setBy] = useState<PressedNow>()
  // The answer is kept while the question about it goes from the screen.
  const [asked, setAsked] = useState<FormData>()
  const [isAsked, setIsAsked] = useState(false)
  // React empties a form once its action is over, whatever came of it. This sends it without that.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const form = new FormData(event.currentTarget, submitter)
    setBy(submitter instanceof HTMLButtonElement ? { name: submitter.name, value: submitter.value } : undefined)
    form.set(STAYS, '')
    if (ask && (!ask.only || form.get(ask.only.name) === ask.only.value)) {
      setAsked(form)
      setIsAsked(true)
    } else startTransition(() => dispatch(form))
  }
  useEffect(() => {
    // The design system goes to the first box to type in that something is wrong with. This does where it is one to tick.
    const [first] = Object.keys((state !== came && state.wrong) || {})
    const named = first === undefined ? null : inside.current?.elements.namedItem(first)
    const ticked = named instanceof RadioNodeList ? named[0] : named
    if (ticked instanceof HTMLInputElement && (ticked.type === 'checkbox' || ticked.type === 'radio')) return takenTo(ticked.form!, ticked)
    return undefined
  }, [state, came])
  const now = pending ? by : undefined
  // In a room only the one that was pressed says so, in as much room as it had.
  const isHeld = isInRoom && now?.name === (button.name ?? '') && now.value === (button.value ?? '')
  const buttons = submit ? (
    <>
      {besides}
      <Button ref={pressed} type="submit" {...button} {...(ask && !ask.only ? { 'aria-haspopup': 'dialog' as const, 'aria-expanded': isAsked } : {})} {...(isHeld ? { 'aria-busy': true } : {})}>
        {isInRoom ? isHeld ? <Pressed>{submit}</Pressed> : submit : pending ? (sending ?? <Locale.Saving />) : submit}
      </Button>
    </>
  ) : null
  const why = state.error ? <Why error={state.error} says={says} page={on.page} onLeave={onLeave} /> : null
  // The page begins at its top: why nothing came of it stands further down.
  const isGoneTo = came.error !== undefined && state === came
  const otherwise = useText(Locale.Wrong)
  // A word that the page has no sentence for is never shown as it is.
  const errors = useMemo(() => Object.fromEntries(Object.entries(state.wrong ?? {}).map(([box, why]) => [box, says[why] ?? (/^[a-z-]+$/.test(why) ? otherwise : why)])), [state, says, otherwise])

  return (
    <TypedContext value={again ?? came.typed}>
      <Form ref={inside} id={id} action={dispatch} onSubmit={onSubmit} busy={pending && !isLong} errors={errors} noValidate {...(inline === 'row' ? { className: styles.among } : {})}>
        <input type="hidden" name={WHOSE} value={on.whose} />
        <WrongContext value={errors}>
          {/* Each box begins with what is typed: so they begin anew with what was. */}
          <FirstContext value={came.wrong && Object.keys(came.wrong)[0]}>
            <PressedContext key={again ? 'again' : 'first'} value={isInRoom ? now : undefined}>
              {children}
            </PressedContext>
          </FirstContext>
        </WrongContext>
        {why && (inline === 'row' || isGoneTo) ? (
          <div className={[inline === 'row' ? styles.whole : '', isGoneTo ? styles.goneTo : ''].join(' ').trim()} {...(isGoneTo ? { tabIndex: -1, autoFocus: true } : {})}>
            {why}
          </div>
        ) : (
          why
        )}
        {over}
        {buttons ? inline ? <div className={styles.row}>{buttons}</div> : <FormActions>{buttons}</FormActions> : null}
        {under}
      </Form>
      {ask ? (
        <AlertDialog open={isAsked} onOpenChange={setIsAsked} source={pressed}>
          <AlertDialogPopup status={ask.status ?? 'warning'} statusLabel={<Locale.StatusWarning />}>
            <AlertDialogBody>
              <AlertDialogTitle>{ask.title}</AlertDialogTitle>
              <AlertDialogDescription>{ask.description}</AlertDialogDescription>
            </AlertDialogBody>
            <AlertDialogActions>
              <Button
                variant="solid"
                destructive={button.destructive}
                onClick={() => {
                  setIsAsked(false)
                  if (asked) startTransition(() => dispatch(asked))
                }}
              >
                {ask.submit ?? submit}
              </Button>
              <AlertDialogCancel>{ask.keep}</AlertDialogCancel>
            </AlertDialogActions>
          </AlertDialogPopup>
        </AlertDialog>
      ) : null}
    </TypedContext>
  )
}
