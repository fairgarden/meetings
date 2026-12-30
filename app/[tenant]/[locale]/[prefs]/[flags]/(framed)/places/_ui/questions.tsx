import type { Restroom, Wheelchair } from '@fairgarden/meetings/lib/kinds'
import { MOST } from '@fairgarden/meetings/lib/place-forms'
import { RadioField, TextField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { Locale } from '../../../_locales'

const UNKNOWN = { value: 'unknown', label: <Locale.NotKnown /> }
const GETS_IN: (Choice & { value: Wheelchair })[] = [{ value: 'yes', label: <Locale.WheelchairYes /> }, { value: 'no', label: <Locale.WheelchairNo /> }, { ...UNKNOWN, value: 'unknown' }]
const HAS: (Choice & { value: Restroom })[] = [
  { value: 'yes', label: <Locale.RestroomYes /> },
  { value: 'accessible', label: <Locale.RestroomAccessible /> },
  { value: 'no', label: <Locale.RestroomNo /> },
  { ...UNKNOWN, value: 'unknown' },
]

export const WheelchairField = ({ was = 'unknown' }: { was?: Wheelchair }) => <RadioField name="wheelchair" label={<Locale.Wheelchair />} beside defaultValue={was} items={GETS_IN} />

export const RestroomFields = ({ was = 'unknown', note = null }: { was?: Restroom; note?: string | null }) => (
  <>
    <RadioField name="restroom" label={<Locale.Restroom />} defaultValue={was} items={HAS} />
    <TextField name="restroom-note" label={<Locale.RestroomNote />} note={<Locale.RestroomNoteExample />} optional most={MOST.restroomNote} defaultValue={note} />
  </>
)
