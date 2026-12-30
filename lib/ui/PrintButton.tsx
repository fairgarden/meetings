'use client'

import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'

/** The browser's own printing, which saves a PDF too. Its menu does the same without this. */
export const PrintButton = ({ children }: { children: ReactNode }) => (
  <Button variant="solid" icon="print" onClick={() => window.print()}>
    {children}
  </Button>
)
