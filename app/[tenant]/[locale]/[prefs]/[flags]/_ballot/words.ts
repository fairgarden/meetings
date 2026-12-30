import { Locale as LocalePages } from '../_locales'

/** What the buttons of a box with names to pick from say. */
export const wordsOfPicking = async () => ({ clear: await LocalePages.PickClear.text(), show: await LocalePages.PickShow.text(), none: await LocalePages.PickNone.text() })
