/** Without a script a page can't ask what is new, so the browser loads it anew every ten seconds. Never on one with a box that somebody may be writing in. */
export const AnewWithoutScript = () => (
  <noscript>
    <meta httpEquiv="refresh" content="10" />
  </noscript>
)
