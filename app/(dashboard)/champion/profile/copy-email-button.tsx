'use client'

// Kept from the old page: copy the sign-in email in one click (Champion copy
// of super-admin/profile/copy-email-button.tsx, with the live "Copied!").
import { useState } from 'react'
import { TEXT_LINK } from './profile-ui'

export function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(email)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard unavailable (e.g. insecure context): the email is visible and selectable.
    }
  }

  return (
    <>
      <button type="button" onClick={copy} className={TEXT_LINK} aria-label="Copy sign-in email">
        {copied ? 'Copied!' : 'Copy'}
      </button>
      <span role="status" className="sr-only">{copied ? 'Sign-in email copied' : ''}</span>
    </>
  )
}
