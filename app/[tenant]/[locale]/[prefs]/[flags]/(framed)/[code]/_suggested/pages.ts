/** Which page what was suggested is read on: the minutes, where they are written, or one decision. */
export type From = 'read' | 'edit' | { item: string }

export const pageOf = (code: string, from: From): string => (from === 'read' ? `/${code}/minutes` : from === 'edit' ? `/${code}/minutes/edit` : `/${code}/changes/${encodeURIComponent(from.item)}`)
