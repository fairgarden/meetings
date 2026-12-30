import { LocaleDecisions as Locale } from '../_locales'

/** Why something was not done, for each of the forms here. */
export const wordsOfForms = async (): Promise<Record<string, string>> => {
  const [changed, same, against, day, why, who, title, motion, next, later] = await Promise.all([Locale.WhyChanged, Locale.WhySamePerson, Locale.AgainstFirst, Locale.NeedsDay, Locale.NeedsWhy, Locale.NeedsWho, Locale.NeedsTitle, Locale.NeedsMotion, Locale.FurtherNoNext, Locale.NeedsLater].map((one) => one.text()))
  return { 'changed-since': changed, 'same-person': same, 'against-first': against, 'needs-day': day, 'needs-why': why, 'needs-who': who, 'needs-title': title, 'needs-motion': motion, 'no-next': next, 'needs-later': later }
}
