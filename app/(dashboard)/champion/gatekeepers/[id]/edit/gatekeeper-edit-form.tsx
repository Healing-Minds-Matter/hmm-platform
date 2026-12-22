'use client'

// The Champion's Edit Gatekeeper panel. Redesign step 4b (Dec 2026) changed
// the look: same fields (the email is shown but can't be changed, and is sent
// as before), checks and server action. The design's "Account status" section
// has the same Deactivate question and action as the Gatekeeper's page.

import { useActionState, useEffect } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { updateGatekeeperAction } from '@/actions/gatekeepers'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { CHAMPION_EMAIL_LOCKED } from '@/lib/account-sign-in'
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'
import { Pill } from '@/components/champion-gatekeepers/gatekeeper-quick-view'
import { CHAMPION_STATUS_TONE, initials } from '@/lib/champion/gatekeepers'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import {
  BODY, FIELD_ERROR, HELP, I, INPUT, LINK_BTN, PRIMARY_BTN, SECONDARY_BTN,
  Field, Icon, LanguagePick, Note, Panel, PanelFoot, PanelHead, ReadOnly, Section,
} from '@/components/champion-gatekeepers/panel-ui'
import { GatekeeperStatusControls } from '../gatekeeper-status-controls'

const T = GATEKEEPER_FORMS_TEXT.edit
const A = GATEKEEPER_FORMS_TEXT.add
const F = GATEKEEPER_FORMS_TEXT

const FORM_ID = 'edit-gatekeeper-form'

interface Gatekeeper {
  id: string
  full_name: string
  email: string
  phone: string | null
  preferred_language: string
  club_id: string
  version: number
  gatekeeper_code: string | null
  is_active: boolean
}

export function GatekeeperEditForm({
  gatekeeper,
  status,
  clubName,
  canDeactivate,
  onClose,
}: {
  gatekeeper: Gatekeeper
  status: PersonCertStatus
  clubName: string
  /** Shows Deactivate / Reactivate beside the account status (HMM-551). */
  canDeactivate: boolean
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
        off={!gatekeeper.is_active}
        title={gatekeeper.full_name}
        sub={[T.sub, gatekeeper.gatekeeper_code].filter(Boolean).join(' · ')}
        extra={<Pill tone={CHAMPION_STATUS_TONE[status]}>{PERSON_CERT_STATUS_LABEL[status]}</Pill>}
        onClose={close}
      />

      <div className={BODY}>
      <form id={FORM_ID} ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-col gap-5">
      <FormErrorsProvider value={fe}>
        <input type="hidden" name="gatekeeper_id" value={gatekeeper.id} />
        <input type="hidden" name="version" value={gatekeeper.version} />
        <input type="hidden" name="club_id" value={gatekeeper.club_id} />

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

          <Section id="edit-gk-certs" title={T.certifications}>
            <p className={HELP}>{T.certNote}</p>
          </Section>
      </FormErrorsProvider>
      </form>

      {/* Outside the edit form: deactivating is its own form and action. */}
      <Section id="edit-gk-status" title={T.status}>
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden="true" className={`h-2.5 w-2.5 flex-none rounded-full ${gatekeeper.is_active ? 'bg-hmm-ok' : 'bg-hmm-muted'}`} />
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-[13.5px] font-semibold text-hmm-ink">{gatekeeper.is_active ? T.active : T.inactive}</b>
            <small className="text-[12.5px] text-hmm-muted">{gatekeeper.is_active ? T.activeHelp : T.inactiveHelp}</small>
          </span>
          {canDeactivate && <GatekeeperStatusControls gatekeeperId={gatekeeper.id} isActive={gatekeeper.is_active} onDone={close} />}
        </div>
      </Section>
      </div>

        <PanelFoot required>
          <button type="button" onClick={close} className={SECONDARY_BTN}>{F.cancel}</button>
          <button type="submit" form={FORM_ID} disabled={isPending} className={PRIMARY_BTN}>
            {!isPending && <Icon>{I.check}</Icon>}
            {isPending ? T.saving : T.save}
          </button>
        </PanelFoot>
    </Panel>
  )
}
