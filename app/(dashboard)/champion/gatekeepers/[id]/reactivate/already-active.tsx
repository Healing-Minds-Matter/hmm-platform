'use client'

// Shown when the Reactivate address is opened for a Gatekeeper who is already active.

import { useRouter } from 'next/navigation'
import { GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import { BODY, I, Icon, Note, Panel, PanelFoot, PanelHead, PRIMARY_BTN } from '@/components/champion-gatekeepers/panel-ui'

const T = GATEKEEPER_FORMS_TEXT.reactivate

export function AlreadyActive({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const close = () => router.push(`/champion/gatekeepers/${id}`)
  return (
    <Panel>
      <PanelHead badge={<Icon className="h-[22px] w-[22px]">{I.reactivate}</Icon>} title={T.title} sub={name} onClose={close} />
      <div className={BODY}>
        <Note>{T.alreadyActive}</Note>
      </div>
      <PanelFoot>
        <button type="button" onClick={close} className={PRIMARY_BTN}>{GATEKEEPER_FORMS_TEXT.close}</button>
      </PanelFoot>
    </Panel>
  )
}
