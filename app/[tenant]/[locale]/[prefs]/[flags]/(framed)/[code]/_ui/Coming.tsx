import { Button } from '@fairgarden/design/actions/button'
import type { Place } from '@fairgarden/meetings/lib/href'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { Attendee } from '@fairgarden/meetings/lib/meetings'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { answer } from '../actions'
import { Locale } from '../../../_locales'

interface Asked {
  code: string
  place: Place
  on: OnPage
  mine: Attendee | undefined
}

const YES = { variant: 'outline', size: 'md', name: 'coming', value: 'yes' } as const
const NO = { variant: 'outline', size: 'md', name: 'coming', value: 'no' } as const

/** They said that they can't, and may still change their mind. */
const After = ({ code, place, on, from }: Omit<Asked, 'mine'> & { from: 'home' | 'meeting' }) => (
  <SendForm action={answer.bind(null, place, code, from)} on={on} inline submit={<Locale.ICanAfterAll />} button={YES}>
    <p>
      <Locale.ComingSaidNo />
    </p>
  </SendForm>
)

/** Whether somebody comes: one touch either way, and why they can't if they like. */
export function Coming({ code, place, on, mine }: Asked) {
  if (mine?.said === 'cannot') return <After code={code} place={place} on={on} from="meeting" />
  const said = mine?.said !== null && mine?.said !== undefined
  return (
    <SendForm
      action={answer.bind(null, place, code, 'meeting')}
      on={on}
      inline
      submit={<Locale.ICannot />}
      button={NO}
      besides={
        said ? null : (
          <Button type="submit" {...YES}>
            <Locale.ICome />
          </Button>
        )
      }
      under={
        <Folded name={<Locale.SayWhy />}>
          <TextField name="reason" label={<Locale.Reason />} note={<Locale.ReasonNote />} optional most={300} />
        </Folded>
      }
    >
      {said ? (
        <p>
          <Locale.ComingSaidYes />
        </p>
      ) : null}
    </SendForm>
  )
}

const FORM = 'coming'

/** The same on the first page, among the other things there are to do about it: only the button to say that they can't. */
export const ICannot = ({ mine }: Pick<Asked, 'mine'>) =>
  mine?.said === 'cannot' ? null : (
    <Button type="submit" form={FORM} {...NO}>
      <Locale.ICannot />
    </Button>
  )

/** The form that button is of, with what became of it. */
export const ComingAtHome = ({ mine, ...asked }: Asked) =>
  mine?.said === 'cannot' ? <After {...asked} from="home" /> : <SendForm id={FORM} action={answer.bind(null, asked.place, asked.code, 'home')} on={asked.on} />
