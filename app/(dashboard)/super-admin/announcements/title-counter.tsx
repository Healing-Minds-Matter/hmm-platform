'use client'

// "42 characters" under the title, with a hint when the app may cut it off
// (HMM-480). A guide only: it never blocks saving. Screen readers hear it
// politely once typing pauses, not on every key.

import { useEffect, useRef, useState } from 'react'
import { TITLE_LONG_HINT, titleCount } from './app-preview'

export function TitleCounter({ id, title }: { id: string; title: string }) {
  const { text, long } = titleCount(title)
  const spoken = long ? `${text}. ${TITLE_LONG_HINT}` : text
  const [announced, setAnnounced] = useState('')
  const last = useRef(spoken)

  useEffect(() => {
    if (last.current === spoken) return
    const timer = setTimeout(() => {
      last.current = spoken
      setAnnounced(spoken)
    }, 1000)
    return () => clearTimeout(timer)
  }, [spoken])

  return (
    <>
      <small id={id} className={`text-[12px] ${long ? 'font-medium text-hmm-amber-ink' : 'text-hmm-ink-2'}`}>{spoken}</small>
      <span aria-live="polite" className="sr-only">{announced}</span>
    </>
  )
}
