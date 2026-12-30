import type { ComponentProps, ReactNode } from 'react'
import Markdown from 'react-markdown'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Quote, QuoteText } from '@fairgarden/design/content/quote'
import type from '@fairgarden/design/utils/type.module.css'
import styles from './words.module.css'

type Components = NonNullable<ComponentProps<typeof Markdown>['components']>

/** The page has headings of its own over any of these. */
const headings = (Level: 'h3' | 'h4'): Components => {
  const Heading = ({ children }: { children?: ReactNode }) => <Level className={type.typeFieldLabel}>{children}</Level>
  return { h1: Heading, h2: Heading, h3: Heading, h4: Heading, h5: Heading, h6: Heading }
}

const COMPONENTS: Components = {
  ...headings('h3'),
  // Another of the policies on this page, or somewhere on the web. Anything else is among the organization's files, and nowhere to go from here.
  a: ({ href, children }) =>
    href?.startsWith('#') ? (
      <TextLink href={href}>{children}</TextLink>
    ) : href && /^(?:https?|mailto):/i.test(href) ? (
      <TextLink href={href} rel="noreferrer">
        {children}
      </TextLink>
    ) : (
      children
    ),
  // "(a)" is its marker, as a section of the bylaws is cited: it needs no bullet beside it.
  li: ({ children }) => {
    const [first, ...rest] = Array.isArray(children) ? (children as ReactNode[]) : [children]
    const [, marker, said] = (typeof first === 'string' && /^(\([a-z]+\))\s+([\s\S]*)$/.exec(first)) || []
    if (!marker) return <li>{children}</li>
    return (
      <li className={styles.lettered}>
        <span className={styles.marker}>{marker}</span>
        {said}
        {rest}
      </li>
    )
  },
  blockquote: ({ children }) => (
    <Quote kind="block">
      <QuoteText>{children}</QuoteText>
    </Quote>
  ),
  // Whoever reads this is not to be known of by wherever a picture is.
  img: ({ alt }) => alt,
}

const DEEPER: Components = { ...COMPONENTS, ...headings('h4') }

/** An organization's own words, as its documents keep them: Markdown, in whatever language and direction those are. */
export function Words({ deeper = false, children }: { /** Under a heading that is itself in a part with one. */ deeper?: boolean; children: string }) {
  return (
    <div dir="auto" className={styles.words}>
      <Markdown components={deeper ? DEEPER : COMPONENTS}>{children}</Markdown>
    </div>
  )
}
