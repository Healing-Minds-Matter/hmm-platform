'use client'

// Personal & Account Details on the Champion My profile page (Champion
// redesign 15): the old form (super-admin/profile/profile-form.tsx) with the
// redesign's look. Same server action and rules (updateProfileAction: full
// name required, 100 / 150 / 200 character limits, phone format and
// "already in use" checks on the server), same labels and messages. The
// sign-in email moved to the side panel. Language follows HMM-507: English
// only, plus a saved Sinhala or Tamil value. After a save the page
// refreshes, so the side panel shows the new name, title and language.
// From the prototype (as on the Super Admin profile card): Discard and Save
// stay off until something changes, with an "Unsaved changes" note, and
// Discard puts back the saved values.

import { useActionState, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { updateProfileAction } from '@/actions/profile'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { CONTROL, HI, Icon } from '@/components/hmm/ui'
import { isDirty, languageOptions, type ProfileDraft } from './profile-model'
import { FIELD_ERROR, FIELD_LABEL, PRIMARY, SECONDARY } from './profile-ui'

const FI = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  tag: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
}

const trimAll = (d: ProfileDraft): ProfileDraft => ({
  full_name: d.full_name.trim(),
  title: d.title.trim(),
  phone: d.phone.trim(),
  office_location: d.office_location.trim(),
  preferred_language: d.preferred_language,
})

type Notice = 'saved' | 'discarded' | null

export function ProfileDetailsForm({ fullName, title, phone, language, officeLocation }: {
  fullName: string
  title: string
  phone: string
  language: string
  officeLocation: string
}) {
  const router = useRouter()
  const [state, formAction, isPending] = useActionState(updateProfileAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen, clear } = fe
  const send = useSubmitWithoutReset(formAction)

  const initial: ProfileDraft = { full_name: fullName, title, phone, office_location: officeLocation, preferred_language: language || 'en' }
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [submitted, setSubmitted] = useState<ProfileDraft | null>(null)
  const [notice, setNotice] = useState<Notice>(null)

  // A successful save becomes the new "saved" values (adjusting state while
  // rendering, as React recommends, rather than in an effect).
  const [seenState, setSeenState] = useState(state)
  if (state !== seenState) {
    setSeenState(state)
    if (state?.success && submitted) {
      setSaved(submitted)
      setDraft(submitted)
      setNotice('saved')
    }
  }

  const dirty = isDirty(saved, draft)

  function set<K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) {
    setDraft(d => ({ ...d, [key]: value }))
    setNotice(null)
    clear(key)
  }

  function discard() {
    setDraft(saved)
    setNotice('discarded')
    for (const k of Object.keys(saved)) clear(k)
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    setSubmitted(trimAll(draft))
    setNotice(null)
    send(e)
  }

  // The side panel shows the name, title and language: refresh them once saved.
  useEffect(() => {
    if (state?.success) router.refresh()
  }, [state, router])

  const formError = formLevelError(state)

  return (
    <section aria-labelledby="pf-head" className="hmm-card hmm-rise min-w-0 px-[22px] pb-[22px] pt-5 hover:transform-none! max-sm:px-4" style={{ '--d': '140ms' } as CSSProperties}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pf-head" className="m-0 font-[family-name:var(--font-inter)]! text-[16px] font-bold! tracking-normal! text-hmm-ink">Personal &amp; Account Details</h2>
        <span className="text-[12px] text-hmm-muted">Basic Info</span>
      </div>
      <p className="mb-4 mt-1 text-[13px] leading-normal text-hmm-ink-2">Manage your personal information, communication preferences, and security settings.</p>

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} aria-busy={isPending}>
        <FormErrorsProvider value={fe}>
          {formError && (
            <p role="alert" className="m-0 mb-4 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formError}</span>
            </p>
          )}

          <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
            <TextField name="full_name" label="Full Legal & Professional Name" required maxLength={100} value={draft.full_name} onChange={v => set('full_name', v)} icon={FI.user} autoComplete="name" />
            <TextField name="title" label="Job Title" maxLength={150} placeholder="e.g. Clinical Oversight Director" value={draft.title} onChange={v => set('title', v)} icon={FI.tag} autoComplete="organization-title" />
            <TextField name="phone" label="Direct Phone" type="tel" maxLength={30} placeholder="+1 (555) 234-5678" value={draft.phone} onChange={v => set('phone', v)} icon={FI.phone} autoComplete="tel" />
            <TextField name="office_location" label="Office Location" maxLength={200} placeholder="e.g. Central Administrative Annex, Suite 400" value={draft.office_location} onChange={v => set('office_location', v)} icon={FI.pin} />

            <fieldset className="col-span-full m-0 min-w-0 border-0 p-0">
              <legend className={`${FIELD_LABEL} mb-1.5 p-0`}>Language</legend>
              <div className="flex flex-wrap gap-2">
                {languageOptions(saved.preferred_language).map(l => {
                  const on = draft.preferred_language === l.value
                  return (
                    <label
                      key={l.value}
                      className={`relative cursor-pointer rounded-full border px-4 py-2 text-[13px] transition-colors has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hmm-focus ${
                        on ? 'border-hmm-amber bg-hmm-amber-tint font-semibold text-hmm-ink' : 'border-hmm-line-strong bg-hmm-surface font-medium text-hmm-ink-2 hover:bg-hmm-subtle'
                      }`}
                    >
                      <input
                        type="radio"
                        name="preferred_language"
                        value={l.value}
                        checked={on}
                        onChange={() => set('preferred_language', l.value)}
                        className="absolute inset-0 m-0 cursor-pointer opacity-0"
                      />
                      {on && <Icon className="-ml-1 mr-1 inline h-3.5 w-3.5 align-[-2px] text-hmm-amber-ink">{HI.check}</Icon>}
                      {l.label}
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </div>

          <div className="mt-[22px] flex flex-wrap items-center gap-2.5 border-t border-hmm-line pt-[18px] max-sm:[&>button]:flex-1">
            <span role="status" className="mr-auto inline-flex min-h-5 items-center gap-1.5 text-[12.5px] max-sm:w-full">
              {dirty ? (
                <span className="inline-flex items-center gap-1.5 text-hmm-amber-ink"><Icon className="h-3.5 w-3.5">{HI.info}</Icon>Unsaved changes</span>
              ) : notice === 'saved' ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-hmm-ink"><Icon className="h-3.5 w-3.5 text-hmm-teal">{HI.check}</Icon>Profile updated successfully.</span>
              ) : notice === 'discarded' ? (
                <span className="text-hmm-ink-2">Changes discarded.</span>
              ) : null}
            </span>
            <button type="button" onClick={discard} disabled={!dirty || isPending} className={SECONDARY}>Discard</button>
            <button type="submit" disabled={!dirty || isPending} className={PRIMARY}>
              <Icon>{HI.check}</Icon>{isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </FormErrorsProvider>
      </form>
    </section>
  )
}

function TextField({ name, label, value, onChange, required, maxLength, placeholder, type = 'text', icon, autoComplete }: {
  name: string
  label: string
  value: string
  onChange: (v: string) => void
  required?: boolean
  maxLength?: number
  placeholder?: string
  type?: string
  icon: ReactNode
  autoComplete?: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={name} className={FIELD_LABEL}>
        {label}{required && <span className="text-hmm-err" aria-hidden="true"> *</span>}
      </label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hmm-muted">{icon}</Icon>
        <input
          id={name}
          name={name}
          type={type}
          required={required}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
          autoComplete={autoComplete}
          className={`${CONTROL} h-[42px] pl-[38px] pr-3 focus:outline-solid`}
        />
      </div>
      <FieldError name={name} className={FIELD_ERROR} />
    </div>
  )
}
