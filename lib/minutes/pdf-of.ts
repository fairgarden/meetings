import { fileOfEdition } from './called.ts'
import { draftOf, editionCalled, pdfOf, readsDraft } from './keeping.ts'
import { printMinutes, printNow } from './print.ts'
import type { Printed, ToPrint } from '../pdf-route.ts'

/** The PDF that an address asks for: of an edition, or of what would be sent now for whoever sees that. */
export const minutesPrinted = async ({ site, place, who, whole }: ToPrint, which: string, request: Request): Promise<Printed | undefined> => {
  const { code } = whole.meeting
  if (which === 'now') {
    const draft = await draftOf(site, code)
    return draft && readsDraft(who, draft.held) ? { name: await fileOfEdition({ kind: 'draft' }, whole), content: await printNow(site, place, draft, request) } : undefined
  }
  const edition = await editionCalled(site, code, which)
  return edition && { name: await fileOfEdition(edition, whole), content: await pdfOf(site, edition, () => printMinutes(site, place, whole, which, request)) }
}
