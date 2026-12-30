import { Locale as LocaleMeeting } from '../_locales'

/** Something that somebody wrote about a place, under the list of what there is to know of it: "How to find it: The side door on Elm Street. Ring twice." */
export const Told = ({ label, what }: { label: string; what: string }) => (
  <p>
    <LocaleMeeting.Told label={label} what={what} />
  </p>
)
