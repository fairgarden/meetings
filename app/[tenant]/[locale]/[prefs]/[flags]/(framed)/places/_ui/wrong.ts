import { LocalePlaces } from '../_locales'

/** A sentence for each word `placeSaidIn` has for what can't be used. */
export const whatIsWrong = async (): Promise<Record<string, string>> => {
  const [name, holds, email, use, opener, nobody, unasked] = await Promise.all([LocalePlaces.NeedsName.text(), LocalePlaces.NotANumber.text(), LocalePlaces.NotAnEmail.text(), LocalePlaces.NeedsUse.text(), LocalePlaces.NeedsOpener.text(), LocalePlaces.NotAMember.text(), LocalePlaces.MembersNotAsked.text()])
  return { 'needs-name': name, 'not-a-number': holds, 'not-an-email': email, 'needs-use': use, 'needs-opener': opener, 'not-a-member': nobody, 'members-not-asked': unasked }
}
