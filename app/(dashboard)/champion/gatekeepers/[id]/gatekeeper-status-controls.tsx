'use client'

import { DeactivationControls } from '@/components/deactivation-controls'
import { deactivateGatekeeperAction } from '@/actions/gatekeepers'
import { GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'

export function GatekeeperStatusControls({
  gatekeeperId,
  isActive,
}: {
  gatekeeperId: string
  isActive: boolean
}) {
  return (
    <DeactivationControls
      entityId={gatekeeperId}
      entityIdFieldName="gatekeeper_id"
      entityLabel="Gatekeeper"
      isActive={isActive}
      reactivateHref={`/champion/gatekeepers/${gatekeeperId}/reactivate`}
      deactivateAction={deactivateGatekeeperAction}
      savedMessage={GATEKEEPER_FORMS_TEXT.edit.deactivated}
    />
  )
}
