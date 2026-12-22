'use client'

// The Champion's Edit Gatekeeper panel. Redesign step 4b (Dec 2026) changed
// only the look: same fields (the email is shown but can't be changed, and is
// sent as before), checks, server action and messages. Deactivating stays on
// the Gatekeeper's page; the design's "Account status" section isn't here.

import { useActionState, useEffect } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { updateGatekeeperAction } from '@/actions/gatekeepers'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { CHAMPION_EMAIL_LOCKED } from '@/lib/account-sign-in'
import { initials } from '@/lib/champion/gatekeepers'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { fill, GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import {
  BODY, FIELD_ERROR, HELP, I, INPUT, LINK_BTN, PRIMARY_BTN, SECONDARY_BTN,
  Field, Icon, LanguagePick, Note, Panel, PanelFoot, PanelHead, ReadOnly, Section,
} from '@/components/champion-gatekeepers/panel-ui'

const T = GATEKEEPER_FORMS_TEXT.edit
const A = GATEKEEPER_FORMS_TEXT.add
const F = GATEKEEPER_FORMS_TEXT

interface Gatekeeper {
  id: string
  full_name: string
  email: string
  phone: string | null
  preferred_language: string
  club_id: string
  version: number
}

export function GatekeeperEditForm({
  gatekeeper,
  clubName,
  onClose,
}: {
  gatekeeper: Gatekeeper
  clubName: string
  onClose?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`/champion/gatekeepers/${gatekeeper.id}`))
  const showSaved = useSavedMessage()
  const [state, formAction, isPending] = useActionState(updateGatekeeperAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)

  useEffect(() => {
    if (state?.success) {
      showSaved(T.saved)
      close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Panel>
      <PanelHead
        badge={initials(gatekeeper.full_name)}
        round
        title={T.title}
        sub={fill(T.sub, { name: gatekeeper.full_name })}
        onClose={close}
      />

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex min-h-0 flex-1 flex-col">
      <FormErrorsProvider value={fe}>
        <input type="hidden" name="gatekeeper_id" value={gatekeeper.id} />
        <input type="hidden" name="version" value={gatekeeper.version} />
        <input type="hidden" name="club_id" value={gatekeeper.club_id} />

        <div className={BODY}>
          {state?.conflict && (
            <Note tone="warn" role="alert">
              {T.conflictA}{' '}
              <button type="button" onClick={() => window.location.reload()} className={`${LINK_BTN} text-[13px]! underline`}>{T.conflictLink}</button>{' '}
              {T.conflictB}
            </Note>
          )}
          {formLevelError(state) && <Note tone="err" role="alert">{formLevelError(state)}</Note>}

          <Section id="edit-gk-personal" title={A.personal}>
            <Field id="full_name" label={A.fullName} required icon={I.user} after={<FieldError name="full_name" className={FIELD_ERROR} />}>
              <input id="full_name" name="full_name" type="text" required defaultValue={gatekeeper.full_name} className={INPUT} />
            </Field>
            <Field
              id="email" label={A.email} required icon={I.lock}
              after={<><FieldError name="email" className={FIELD_ERROR} /><p id="email-hint" className={HELP}>{CHAMPION_EMAIL_LOCKED}</p></>}
            >
              <input
                id="email" name="email" type="email" required defaultValue={gatekeeper.email}
                readOnly aria-describedby="email-hint"
                className={`${INPUT} cursor-default border-dashed bg-hmm-subtle! text-hmm-ink-2`}
              />
            </Field>
            <Field id="phone" label={A.phone} required icon={I.phone} after={<FieldError name="phone" className={FIELD_ERROR} />}>
              <input id="phone" name="phone" type="tel" required defaultValue={gatekeeper.phone ?? ''} className={INPUT} />
            </Field>
            <LanguagePick legend={A.language} value={gatekeeper.preferred_language} />
          </Section>

          <Section id="edit-gk-club" title={T.assignedClub}>
            <ReadOnly icon={I.club} value={clubName} tag={A.yourClub} />
            <FieldError name="club_id" className={FIELD_ERROR} />
          </Section>

          <Note>{T.certNote}</Note>
        </div>

        <PanelFoot required>
          <button type="button" onClick={close} className={SECONDARY_BTN}>{F.cancel}</button>
          <button type="submit" disabled={isPending} className={PRIMARY_BTN}>
            {!isPending && <Icon>{I.check}</Icon>}
            {isPending ? T.saving : T.save}
          </button>
        </PanelFoot>
      </FormErrorsProvider>
      </form>
    </Panel>
  )
}
