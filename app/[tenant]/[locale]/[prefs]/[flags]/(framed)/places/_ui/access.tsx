import { Locale } from '../../../_locales'

/** Whether everybody gets in, and whether there is a restroom, as a list of places says it. What nobody has asked is said to be that. */
export const GETS_IN = { yes: <Locale.PlaceWheelchairYes />, no: <Locale.PlaceWheelchairNo />, unknown: <Locale.PlaceWheelchairUnknown /> }
export const HAS_RESTROOM = { yes: <Locale.PlaceRestroomYes />, accessible: <Locale.PlaceRestroomAccessible />, no: <Locale.PlaceRestroomNo />, unknown: <Locale.PlaceRestroomUnknown /> }
