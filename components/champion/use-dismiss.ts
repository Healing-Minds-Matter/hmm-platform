import { useEffect, useRef, type RefObject } from 'react'

/** While `open`, a click outside `box` or the Esc key calls `onDismiss`. */
export function useDismiss(open: boolean, box: RefObject<HTMLElement | null>, onDismiss: (how: 'outside' | 'escape') => void) {
  const latest = useRef(onDismiss)
  useEffect(() => { latest.current = onDismiss }, [onDismiss])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) latest.current('outside') }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') latest.current('escape') }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, box])
}
