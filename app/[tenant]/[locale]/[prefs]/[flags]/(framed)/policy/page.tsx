import type { Metadata } from 'next'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { ScrollArea } from '@fairgarden/design/data/scroll-area'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@fairgarden/design/disclosure/collapsible'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Tag } from '@fairgarden/design/feedback/tag'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { rulesToRead, type DisclosedPackage, type DocumentPage, type Layer } from '@fairgarden/meetings/lib/policy'
import { procedureUrl } from '@fairgarden/meetings/lib/site'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import { memberOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { LocalePolicy } from './_locales'
import styles from './policy.module.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.OurRules.text() }
}

function RelatedLinks({ related }: { related: DisclosedPackage['related'] }) {
  if (related.length === 0) return null
  return (
    <span className={styles.links}>
      {related.map((resource) => (
        <TextLink key={resource.ref} href={resource.ref} rel="noreferrer">
          {resource.description ?? resource.ref}
        </TextLink>
      ))}
    </span>
  )
}

/** Whose rules a file holds: the organization's, or the package they came from. */
function LayerTag({ layer }: { layer: Layer | undefined }) {
  if (!layer) return null
  const name = layer.package?.split('/').pop() ?? layer.path
  return (
    <span>
      <Tag>
        {layer.role === 'organization' ? <LocalePolicy.LayerOrganization /> : <LocalePolicy.LayerFrom name={layer.version ? `${name} ${layer.version}` : name} />}
      </Tag>
    </span>
  )
}

/** A file of rules, folded away: by its name, where there is more than one to tell apart. */
function Source({ source, layers, named = true }: { source: DisclosedPackage['sources'][number]; layers: readonly Layer[]; named?: boolean }) {
  return (
    <Collapsible className={styles.rego}>
      <CollapsibleTrigger openLabel={<span className={styles.path}>{named ? <LocalePolicy.HideSource path={source.path} /> : <LocalePolicy.HideRego />}</span>}>
        <span className={styles.path}>{named ? <LocalePolicy.ReadSource path={source.path} /> : <LocalePolicy.ReadRego />}</span>
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className={styles.source}>
          <LayerTag layer={layers.find(({ path }) => path === source.layer)} />
          {/* As it is written: a long line is scrolled to, with the keyboard too, rather than broken. */}
          <ScrollArea kind="wide" label={source.path} className={styles.code}>
            <pre className={type.typeData} dir="ltr">
              {source.text}
            </pre>
          </ScrollArea>
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}

/** Where it is in the organization's documents, by its number there: a link, where there is a service to read them in. */
function Cited({ documents, cited, policy }: Pick<DocumentPage, 'cited' | 'policy'> & { documents: string | undefined }) {
  if (!documents || !cited || !policy) return null
  const number = `${cited.number ?? ''}${cited.item ? `(${cited.item})` : ''}`
  const place = [cited.chapter, number].filter(Boolean).join(', ')
  if (!place) return null
  return (
    <span className={type.typeCaption}>
      <TextLink href={`${documents}/${policy.of ? `parents/${encodeURIComponent(policy.of)}/` : ''}policies/${encodeURIComponent(policy.id)}`}>
        {cited.in === 'bylaws' ? <LocalePolicy.CitedBylaws number={number} /> : <LocalePolicy.CitedProcedures place={place} />}
      </TextLink>
    </span>
  )
}

/**
 * One of the organization's own policies, as its documents are read: the
 * words that were adopted, and under them, folded away, the Rego a program
 * reads them as. Where a policy has no page, what its Rego says in words.
 */
function OwnPolicy({
  page: { id, title, words, cited, policy },
  packages,
  layers,
  documents,
}: {
  page: DocumentPage
  packages: readonly DisclosedPackage[]
  layers: readonly Layer[]
  /** Where the documents are read. */
  documents: string | undefined
}) {
  return (
    <Section id={id} title={<bdi>{title}</bdi>}>
      {words ? <Words>{words}</Words> : null}
      <Cited documents={documents} cited={cited} policy={policy} />
      {packages.map((pkg) => (
        <Stack key={pkg.name} tight>
          {packages.length > 1 ? (
            <strong>
              <bdi>{pkg.title ?? pkg.name}</bdi>
            </strong>
          ) : null}
          {words
            ? null
            : pkg.decisions.map(({ path, description }) =>
                description ? (
                  <p key={path} dir="auto" className={styles.words}>
                    {description}
                  </p>
                ) : null
              )}
          <RelatedLinks related={[...pkg.related, ...pkg.decisions.flatMap(({ related }) => related)]} />
          {pkg.sources.map((source) => (
            <Source key={source.path} source={source} layers={layers} named={pkg.sources.length > 1} />
          ))}
        </Stack>
      ))}
    </Section>
  )
}

/**
 * What the organization has decided about its meetings, in its own words: what
 * this service goes by. The rest of the organization's policy is not here, nor
 * is what it keeps to itself.
 */
export default async function PolicyPage(props: PageProps) {
  const { site } = await memberOf(props, '/policy')
  const { engine, disclosure, pages, unavailable } = await rulesToRead(site)
  const documents = procedureUrl(site)
  return (
    <Page title={<Locale.OurRules />} lede={<Locale.OurRulesLede />}>
      {unavailable ? (
        <Alert status="danger" statusLabel={<Locale.StatusError />} title={<LocalePolicy.Unavailable />}>
          <LocalePolicy.UnavailableDetail />
        </Alert>
      ) : engine === 'builtin' || (disclosure && pages.length === 0) ? (
        <Stack>
          <p>
            <LocalePolicy.NothingSaid />
          </p>
          {documents ? (
            <p>
              <TextLink href={documents}>
                <LocalePolicy.ReadDocuments />
              </TextLink>
            </p>
          ) : null}
        </Stack>
      ) : !disclosure ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocalePolicy.Undisclosed />}>
          <LocalePolicy.UndisclosedDetail />
        </Alert>
      ) : null}
      {pages.map((page) => (
        <OwnPolicy key={page.id} page={page} packages={disclosure!.packages.filter(({ name }) => page.packages.includes(name))} layers={disclosure!.layers} documents={documents} />
      ))}
      {disclosure?.withheld ? (
        <Note>
          <LocalePolicy.Withheld />
        </Note>
      ) : null}
    </Page>
  )
}
