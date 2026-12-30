'use client'

import { TableOfContents, useActiveHeading, type TableOfContentsItem } from '@fairgarden/design/navigation/table-of-contents'

/**
 * A document's contents, in the frame, with the part in view marked: beside
 * the document where there is room for a column, or else one line over it that
 * opens the list.
 */
export function Contents({ items, label }: { items: readonly TableOfContentsItem[]; label: string }) {
  const active = useActiveHeading(items.map(({ id }) => id))
  return <TableOfContents items={items} activeId={active} label={label} />
}
