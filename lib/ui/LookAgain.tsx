'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Has the page brought up to date every so often while somebody looks at it, for what somebody else does to the same. What is typed stays. */
export function LookAgain({ every = 10 }: { /** Seconds. */ every?: number }) {
  const router = useRouter()
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') router.refresh()
    }
    const timer = setInterval(look, every * 1000)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [router, every])
  return null
}
