// The first page has none. Said here, and for every page that one with contents
// links to, not only in `default`: going from page to page, a slot keeps what
// it last had until it is told. A `[...rest]` would do for all of them, but
// then it is taken for a page of `(window)` too, which has no such slot, and
// none of those is found.
export { default } from './default'
