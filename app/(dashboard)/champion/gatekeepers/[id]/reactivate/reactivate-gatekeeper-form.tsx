'use client'

// The Champion's Reactivate Gatekeeper panel. Moved here from the Super Admin
// folder in redesign step 4b (only the Champion portal used it; Super Admins
// use super-admin/gatekeepers/[id]/reactivate/reactivate-gatekeeper-sheet.tsx).
// Only the look changed: same club choice, checks, server action and
// messages. Opened as a page, it goes back to the Champion's Gatekeeper page
// (it used to go to the Super Admin one).

import { useActionState, useEffect } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { reactivateGatekeeperAction } from '@/actions/gatekeepers'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { initials } from '@/lib/champion/gatekeepers'
import { GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import {
  BODY, CHEVRON, FIELD_ERROR, HELP, I, PRIMARY_BTN, SECONDARY_BTN, SELECT,
  Field, Icon, Note, Panel, PanelFoot, PanelHead, Section,
} from '@/components/champion-gatekeepers/panel-ui'

const T = GATEKEEPER_FORMS_TEXT.reactivate
const F = GATEKEEPER_FORMS_TEXT

interface Gatekeeper { id: string; full_name: string; email: string; club_id: string | null }
interface Club { id: string; name: string; is_active?: boolean }

export function ReactivateGatekeeperForm({
  gatekeeper,
  currentClub,
  activeClubs,
  onClose,
}: {
  gatekeeper: Gatekeeper
  currentClub: Club | null
  activeClubs: Club[]
  onClose?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`/champion/gatekeepers/${gatekeeper.id}`))
  const [state, formAction, isPending] = useActionState(reactivateGatekeeperAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const clubIsInactive = currentClub && !currentClub.is_active

  useEffect(() => {
    if (state?.success) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Panel>
      <PanelHead
        badge={initials(gatekeeper.full_name)}
        round
        off
        title={T.title}
        sub={`${gatekeeper.full_name} · ${gatekeeper.email}`}
        onClose={close}
      />

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex min-h-0 flex-1 flex-col">
      <FormErrorsProvider value={fe}>
        <input type="hidden" name="gatekeeper_id" value={gatekeeper.id} />
        <div className={BODY}>
          {clubIsInactive && (
            <Note tone="warn">
              <strong className="font-semibold">{currentClub.name}</strong> {T.clubInactive}
            </Note>
          )}
          {formLevelError(state) && <Note tone="err" role="alert">{formLevelError(state)}</Note>}

          <Section>
            <Field
              id="club_id" label={T.club} required icon={I.club}
              after={<><FieldError name="club_id" className={FIELD_ERROR} /><p className={HELP}>{T.clubHelp}</p></>}
            >
              <select
                id="club_id"
                name="club_id"
                required
                defaultValue={!clubIsInactive ? (gatekeeper.club_id ?? '') : ''}
                style={{ backgroundImage: CHEVRON }}
                className={SELECT}
              >
                <option value="">{T.selectClub}</option>
                {activeClubs.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
          </Section>
        </div>
        <PanelFoot required>
          <button type="button" onClick={close} className={SECONDARY_BTN}>{F.cancel}</button>
          <button type="submit" disabled={isPending} className={PRIMARY_BTN}>
            {!isPending && <Icon>{I.reactivate}</Icon>}
            {isPending ? T.pending : T.button}
          </button>
        </PanelFoot>
      </FormErrorsProvider>
      </form>
    </Panel>
  )
}
