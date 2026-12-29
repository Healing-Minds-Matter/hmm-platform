'use client'

import { useState } from 'react'
import { ATTACHMENT_ACCEPT, checkAttachment } from '@/lib/certificates'
import { useFormKit } from '@/components/certifications/cert-theme'

// A certificate's file input. HMM-559: a wrong type or a file over 10 MB is
// reported as soon as it's chosen, not only on save.
export function AttachmentField({ id, label, hint }: { id: string; label: string; hint: string }) {
  const K = useFormKit()
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <label className={K.LABEL} htmlFor={id}>{label}</label>
      <input
        id={id}
        type="file"
        name="attachment"
        accept={ATTACHMENT_ACCEPT}
        className={K.file}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
        aria-invalid={error ? true : undefined}
        onChange={e => {
          const file = e.currentTarget.files?.[0] ?? null
          const checked = checkAttachment(file)
          const message = checked && 'error' in checked ? checked.error : null
          setError(message)
          e.currentTarget.setCustomValidity(message ?? '')
        }}
      />
      <p id={`${id}-hint`} className={K.HINT}>{hint}</p>
      {error && <p id={`${id}-error`} role="alert" className={`mt-1.5 rounded-lg px-3 py-2 text-[13px] font-medium ${K.error}`}>{error}</p>}
    </div>
  )
}
