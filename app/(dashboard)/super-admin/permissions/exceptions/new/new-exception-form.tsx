'use client'

import { useActionState, useEffect, useState } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { grantIndividualExceptionAction, searchPermissionPeopleAction } from '@/actions/permissions'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { permissionCategoryTitle } from '@/lib/access-list'
import { SHEET_FORM, SheetBody, SheetFooter, SheetSection } from '@/components/hmm/side-sheet'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { HI, Icon, LABEL } from '@/components/hmm/ui'
import { roleDefaultHint, type PickerPerson, type RoleDefault } from '@/lib/permission-form-view'
import { BTN_P, BTN_S } from '../../perm-ui'
import { SAVED } from '../../permissions-view'
import { PersonPicker } from '../../person-picker'

export interface PermissionOption {
  key: string
  label: string
  category: string
  restricted_to: string | null
}

const ERR_FIELD = 'mt-0! text-hmm-err!'

// Add exception (portal redesign, HMM-346), shown in a side sheet. Sheet row
// 60: one person, several permissions at once, ticked by module. Super-Admin-
// only permissions are left out: they can't be given to anyone else, and no
// Champion or Gatekeeper has them to deny.
export function NewExceptionForm({ hasPeople, permissions, roleDefaults, onClose }: {
  /** Whether any active Champion or Gatekeeper exists (HMM-632: people are searched as you type). */
  hasPeople: boolean
  permissions: PermissionOption[]
  /** For the "Role default" hints only (HMM-479). Null when they couldn't be loaded: no hints. */
  roleDefaults: RoleDefault[] | null
  onClose: () => void
}) {
  const [state, formAction, isPending] = useActionState(grantIndividualExceptionAction, null)
  const submit = useSubmitWithoutReset(formAction)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const [allow, setAllow] = useState(true)
  const [chosen, setChosen] = useState<string[]>([])
  const [person, setPerson] = useState<PickerPerson | null>(null)

  // Everything saved: close. Otherwise stay and show what was skipped or refused.
  const [seen, setSeen] = useState(state)
  if (state !== seen) {
    setSeen(state)
    if (state?.success && state.allSaved) onClose()
  }
  // A partly saved exception keeps its summary in the panel instead (HMM-496).
  const showSaved = useSavedMessage()
  useEffect(() => {
    if (state?.success && state.allSaved) showSaved(SAVED.exceptionGranted)
  }, [state, showSaved])

  const grantable = permissions.filter(p => p.restricted_to !== 'super_admin')
  const categories = [...new Set(grantable.map(p => p.category))]
  const toggle = (key: string) => setChosen(c => (c.includes(key) ? c.filter(k => k !== key) : [...c, key]))
  const role = person?.role

  return (
    <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className={SHEET_FORM}>
      <FormErrorsProvider value={fe}>
        <SheetBody>
          {formLevelError(state) && (
            <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formLevelError(state)}</span>
            </p>
          )}
          {state?.summary && state.summary.length > 0 && (
            <div role="status" className={`rounded-xl border px-3.5 py-3 text-[13px] text-hmm-ink ${state.success ? 'border-hmm-ok/40 bg-hmm-ok-soft' : 'border-hmm-amber/40 bg-hmm-amber-tint'}`}>
              {state.summary.map(line => <p key={line} className="m-0">{line}</p>)}
            </div>
          )}

          <SheetSection title="Who and what">
            <div className="flex flex-col gap-1.5">
              <PersonPicker name="user_id" label="Person" placeholder="Select a Champion or Gatekeeper…" search={searchPermissionPeopleAction} value={person} onChange={setPerson} />
              <FieldError name="user_id" className={ERR_FIELD} />
              {!hasPeople && <p className="m-0 text-[12px] text-hmm-muted">No active Champions or Gatekeepers exist yet.</p>}
            </div>

            <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
              <legend className={`${LABEL} mb-1.5 p-0`}>Setting <span className="text-hmm-err">*</span></legend>
              <input type="hidden" name="is_enabled" value={String(allow)} />
              <div className="flex gap-2">
                {[{ v: true, label: 'Allow', dot: 'bg-hmm-ok' }, { v: false, label: 'Deny', dot: 'bg-hmm-err' }].map(o => (
                  <label key={o.label} className={`flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border text-[13.5px] font-semibold focus-within:outline-solid focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-hmm-focus ${
                    allow === o.v ? 'border-hmm-amber bg-hmm-amber-tint text-hmm-ink' : 'border-hmm-line-strong bg-hmm-surface text-hmm-ink-2'
                  }`}>
                    <input type="radio" name="setting_choice" checked={allow === o.v} onChange={() => setAllow(o.v)} className="sr-only" />
                    <i aria-hidden="true" className={`h-2 w-2 rounded-full ${o.dot}`} />{o.label}
                  </label>
                ))}
              </div>
              <p className="m-0 text-[12px] text-hmm-muted">This overrides the person’s group settings and role default for each permission you tick.</p>
            </fieldset>
          </SheetSection>

          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2 p-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">
              Permissions <span className="text-hmm-err">*</span> <span className="font-medium normal-case tracking-normal">({chosen.length} chosen)</span>
            </legend>
            <div className="flex flex-col gap-3 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-4">
              {categories.map(cat => (
                <div key={cat} role="group" aria-labelledby={`cat-${cat.replace(/[^a-z0-9]+/gi, '-')}`}>
                  <p id={`cat-${cat.replace(/[^a-z0-9]+/gi, '-')}`} className="m-0 mb-1 text-[12px] font-semibold text-hmm-ink-2">{permissionCategoryTitle(cat)}</p>
                  {grantable.filter(p => p.category === cat).map(p => {
                    const hint = roleDefaultHint(roleDefaults, role, p.key)
                    return (
                    <label key={p.key} className="flex cursor-pointer items-start gap-2.5 rounded-lg py-1 text-[13px] text-hmm-ink">
                      <input
                        type="checkbox"
                        name="permissions"
                        value={p.key}
                        checked={chosen.includes(p.key)}
                        onChange={() => toggle(p.key)}
                        className="mt-0.5 h-4 w-4 flex-none accent-[var(--hmm-amber)] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
                      />
                      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-x-3 max-sm:flex-col">
                        <span>{p.label}</span>
                        {hint && <small className="whitespace-nowrap text-[12px] text-hmm-ink-2">{hint}</small>}
                      </span>
                    </label>
                    )
                  })}
                </div>
              ))}
              {categories.length === 0 && <p className="m-0 text-[13px] text-hmm-muted">No permissions can be given as exceptions.</p>}
            </div>
            <FieldError name="permissions" className={`${ERR_FIELD} mt-1.5!`} />
            <p className="m-0 mt-1.5 text-[12px] text-hmm-muted">Permissions the person already has (or, for Deny, already doesn’t) are skipped and listed after saving.</p>
          </fieldset>
        </SheetBody>
        <SheetFooter hint="* Required">
          <button type="button" onClick={onClose} className={BTN_S}>{state?.success ? 'Done' : 'Cancel'}</button>
          <button type="submit" disabled={isPending} className={BTN_P}>
            <Icon className="h-4 w-4">{HI.check}</Icon>{isPending ? 'Granting…' : 'Grant exception'}
          </button>
        </SheetFooter>
      </FormErrorsProvider>
    </form>
  )
}
