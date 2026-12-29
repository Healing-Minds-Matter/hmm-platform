'use client'

// Sets the browser tab title on pages that can't export metadata (HMM-555:
// not-found pages). A <title> element is not enough there: Next puts the
// layout's "HMM Platform" title first, and browsers use the first one.

import { useEffect } from 'react'

export function TabTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = title
  }, [title])
  return null
}
