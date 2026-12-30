import { cache } from 'react'
import { notFound } from 'next/navigation'
import { whoIs } from './meetings'
import { standingOf } from './people'
import { keepsTemplates, type Who } from './rights'
import { memberOf, viewerOf, type MemberHere, type PageProps } from './viewer'

/** Whoever is looking, once for the frame and the page in it, where the templates are theirs to keep. */
const keeperHere = cache(async (segment: string) => {
  const { site, session } = await viewerOf(segment)
  if (!session) return undefined
  const who = await whoIs(site, await standingOf(site.tenant, session.sub))
  return keepsTemplates(who) ? { who, name: session.name ?? null } : undefined
})

export const seesTemplates = async (segment: string): Promise<boolean> => (await keeperHere(segment)) !== undefined

export interface TemplatesHere extends MemberHere {
  who: Who
  /** Their account, and what to call them where a motion is shown as theirs. */
  sub: string
  name: string | null
}

/** A page of the templates, for whoever keeps them: for anybody else there is no such page. */
export const templatesHere = async (props: PageProps, page: string): Promise<TemplatesHere> => {
  const member = await memberOf(props, page)
  const keeper = await keeperHere((await props.params).tenant)
  if (!keeper) notFound()
  return { ...member, who: keeper.who, sub: keeper.who.sub, name: keeper.name }
}
