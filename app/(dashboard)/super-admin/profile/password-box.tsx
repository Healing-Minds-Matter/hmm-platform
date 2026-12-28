'use client'

import { Icon } from '@/components/hmm/ui'
import { BOX, FOCUS_RING } from './profile-ui'

const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const EYE_OFF = <><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.3 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.3-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>

// A password box with a show/hide button, for the Profile sheets. Text is
// 16px so iOS Safari doesn't zoom the page on focus (Fix J).
export function PasswordBox({ id, name, autoComplete, visible, onToggle, value, onChange, describedBy, matched = false }: {
  id: string
  name: string
  autoComplete: 'current-password' | 'new-password'
  visible: boolean
  onToggle: () => void
  value?: string
  onChange?: (v: string) => void
  /** Id of a hint under the box. */
  describedBy?: string
  /** Green border once the confirm box matches. */
  matched?: boolean
}) {
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        required
        autoComplete={autoComplete}
        value={value}
        onChange={onChange ? e => onChange(e.target.value) : undefined}
        aria-describedby={describedBy}
        className={`${BOX} pr-11 text-[16px] ${matched ? 'border-hmm-ok!' : ''}`}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={id}
        className={`absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-hmm-muted hover:text-hmm-ink ${FOCUS_RING}`}
      >
        <Icon className="h-4 w-4">{visible ? EYE_OFF : EYE}</Icon>
      </button>
    </div>
  )
}
