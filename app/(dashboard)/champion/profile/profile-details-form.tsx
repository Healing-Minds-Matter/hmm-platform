'use client'

// Personal & Account Details on the Champion My profile page (Champion
// redesign 15): the old form (super-admin/profile/profile-form.tsx) with the
// redesign's look. Same server action and rules (updateProfileAction: full
// name required, 100 / 150 / 200 character limits, phone format and
// "already in use" checks on the server), same labels and messages, and
// Cancel still puts back the saved values. The sign-in email moved to the
// side panel. Language follows HMM-503 (#159): English, plus a saved
// Sinhala or Tamil value. After a save the page refreshes, so the side
// panel shows the new name, title and language.

import { useActionState, useEffect, type CSSProperties, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { updateProfileAction } from '@/actions/profile'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { CONTROL, HI, Icon } from '@/components/hmm/ui'
import { languageOptions } from './profile-model'
import { FIELD_ERROR, FIELD_LABEL, PRIMARY, SECONDARY } from './profile-ui'

const FI = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  tag: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
}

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
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const formError = formLevelError(state)

  // The side panel shows the name, title and language: refresh them once saved.
  useEffect(() => {
    if (state?.success) router.refresh()
  }, [state, router])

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
          {state?.success && (
            <p role="status" className="m-0 mb-4 flex items-start gap-2.5 rounded-xl border border-hmm-ok/40 bg-hmm-ok-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-teal">{HI.check}</Icon><span>Profile updated successfully.</span>
            </p>
          )}

          <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
            <TextField name="full_name" label="Full Legal & Professional Name" required maxLength={100} defaultValue={fullName} icon={FI.user} autoComplete="name" />
            <TextField name="title" label="Job Title" maxLength={150} placeholder="e.g. Clinical Oversight Director" defaultValue={title} icon={FI.tag} autoComplete="organization-title" />
            <TextField name="phone" label="Direct Phone" type="tel" maxLength={30} placeholder="+1 (555) 234-5678" defaultValue={phone} icon={FI.phone} autoComplete="tel" />
            <TextField name="office_location" label="Office Location" maxLength={200} placeholder="e.g. Central Administrative Annex, Suite 400" defaultValue={officeLocation} icon={FI.pin} />

            <fieldset className="col-span-full m-0 min-w-0 border-0 p-0">
              <legend className={`${FIELD_LABEL} mb-1.5 p-0`}>Language</legend>
              <div className="flex flex-wrap gap-2">
                {languageOptions(language).map(l => (
                  // Styled from the radio's own checked state, so Cancel (a form reset) moves the highlight back too.
                  <label
                    key={l.value}
                    className="group relative cursor-pointer rounded-full border border-hmm-line-strong bg-hmm-surface px-4 py-2 text-[13px] font-medium text-hmm-ink-2 transition-colors hover:bg-hmm-subtle has-[:checked]:border-hmm-amber has-[:checked]:bg-hmm-amber-tint has-[:checked]:font-semibold has-[:checked]:text-hmm-ink has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hmm-focus"
                  >
                    <input type="radio" name="preferred_language" value={l.value} defaultChecked={(language || 'en') === l.value} className="absolute inset-0 m-0 cursor-pointer opacity-0" />
                    <Icon className="-ml-1 mr-1 hidden h-3.5 w-3.5 align-[-2px] text-hmm-amber-ink group-has-[:checked]:inline">{HI.check}</Icon>
                    {l.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="mt-[22px] flex flex-wrap items-center justify-end gap-2.5 border-t border-hmm-line pt-[18px] max-sm:[&>button]:flex-1">
            <button type="reset" className={SECONDARY}>Cancel</button>
            <button type="submit" disabled={isPending} className={PRIMARY}>
              <Icon>{HI.check}</Icon>{isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </FormErrorsProvider>
      </form>
    </section>
  )
}

function TextField({ name, label, defaultValue, required, maxLength, placeholder, type = 'text', icon, autoComplete }: {
  name: string
  label: string
  defaultValue: string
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
          defaultValue={defaultValue}
          autoComplete={autoComplete}
          className={`${CONTROL} h-[42px] pl-[38px] pr-3 focus:outline-solid`}
        />
      </div>
      <FieldError name={name} className={FIELD_ERROR} />
    </div>
  )
}
