'use client'

// The Champion's Reactivate Gatekeeper panel. Moved here from the Super Admin
// folder in redesign step 4b (only the Champion portal used it; Super Admins
// use super-admin/gatekeepers/[id]/reactivate/reactivate-gatekeeper-sheet.tsx).
// Only the look changed: same club choice, checks, server action and
// messages. Opened as a page, it goes back to the Champion's Gatekeeper page
// (it used to go to the Super Admin one).

import { useActionState } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { reactivateGatekeeperAction, type GatekeeperActionState } from '@/actions/gatekeepers'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { PERSON_CERT_STATUS_LABEL } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'
import { Pill } from '@/components/champion-gatekeepers/gatekeeper-quick-view'
import { CHAMPION_STATUS_TONE, initials } from '@/lib/champion/gatekeepers'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import {
  BODY, CHEVRON, FIELD_ERROR, HELP, I, PRIMARY_BTN, SECONDARY_BTN, SELECT,
  Field, Icon, Note, Panel, PanelFoot, PanelHead, Section,
} from '@/components/champion-gatekeepers/panel-ui'

const T = GATEKEEPER_FORMS_TEXT.reactivate
const F = GATEKEEPER_FORMS_TEXT

interface Gatekeeper { id: string; full_name: string; email: string; gatekeeper_code: string | null; club_id: string | null }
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
  const showSaved = useSavedMessage()
  // Done as soon as the server confirms, not in an effect: the refreshed page
  // may already have taken this form away, as the Gatekeeper is now active.
  const [state, formAction, isPending] = useActionState(async (prev: GatekeeperActionState, fd: FormData) => {
    const result = await reactivateGatekeeperAction(prev, fd)
    if (result?.success) {
      showSaved(T.reactivated)
      close()
    }
    return result
  }, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const clubIsInactive = currentClub && !currentClub.is_active

  return (
    <Panel>
      <PanelHead
        badge={initials(gatekeeper.full_name)}
        round
        off
        title={T.title}
        sub={`${gatekeeper.full_name} · ${gatekeeper.gatekeeper_code ?? gatekeeper.email}`}
        extra={<Pill tone={CHAMPION_STATUS_TONE.inactive}>{PERSON_CERT_STATUS_LABEL.inactive}</Pill>}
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

          <Section id="reactivate-gk-club" title={T.clubSection}>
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
