'use client'

import { DeactivationControls } from '@/components/deactivation-controls'
import { deactivateGatekeeperAction } from '@/actions/gatekeepers'
import { GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'

export function GatekeeperStatusControls({
  gatekeeperId,
  isActive,
  onDone,
}: {
  gatekeeperId: string
  isActive: boolean
  /** Closes the Edit panel when opened from there. */
  onDone?: () => void
}) {
  return (
    <DeactivationControls
      entityId={gatekeeperId}
      entityIdFieldName="gatekeeper_id"
      entityLabel="Gatekeeper"
      isActive={isActive}
      reactivateHref={`/champion/gatekeepers/${gatekeeperId}/reactivate`}
      deactivateAction={deactivateGatekeeperAction}
      onDone={onDone}
      savedMessage={GATEKEEPER_FORMS_TEXT.edit.deactivated}
    />
  )
}
