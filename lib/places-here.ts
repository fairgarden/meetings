import { cache } from 'react'
import { notFound } from 'next/navigation'
import { whoIs } from './meetings'
import { standingOf } from './people'
import { placesRights } from './places'
import type { Who } from './rights'
import { memberOf, viewerOf, type MemberHere, type PageProps } from './viewer'

/** What whoever is looking has to do with the list of places, once for the frame and the page in it. */
const rightsHere = cache(async (segment: string) => {
  const { site, session } = await viewerOf(segment)
  if (!session) return { sees: false, books: false }
  const standing = await standingOf(site.tenant, session.sub)
  return placesRights(site, await whoIs(site, standing), standing.roles, 'Show')
})

export const seesPlaces = async (segment: string): Promise<boolean> => (await rightsHere(segment)).sees

export interface PlacesHere extends MemberHere {
  who: Who
  /** Whether they may book one, and so know whom to ask there, and change the list. */
  books: boolean
}

/** A page of the list, for whoever it is for: for anybody else there is no such page. With `toBook` it is only for whoever books. */
export const placesHere = async (props: PageProps, page: string, { toBook = false }: { toBook?: boolean } = {}): Promise<PlacesHere> => {
  const member = await memberOf(props, page)
  const { sees, books } = await rightsHere((await props.params).tenant)
  if (!(toBook ? books : sees)) notFound()
  return { ...member, books, who: await whoIs(member.site, member.standing) }
}
