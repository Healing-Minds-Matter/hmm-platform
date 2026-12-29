'use client'

// Shown instead of a Gatekeeper form when its address is opened without the
// permission (HMM-551): over the list, or as a page of its own.

import { useRouter } from 'next/navigation'
import { CHAMPION_GATEKEEPERS_PATH } from '@/lib/champion/gatekeepers'
import { GATEKEEPER_FORMS_TEXT, NO_PERMISSION_TEXT } from '@/lib/champion/text'
import { BODY, ChampionSheet, I, Icon, Note, Panel, PanelFoot, PanelHead, PanelPage, SECONDARY_BTN } from './panel-ui'

type Form = keyof typeof NO_PERMISSION_TEXT.gatekeepers

function NoPermissionPanel({ form, onClose }: { form: Form; onClose: () => void }) {
  const { title, message } = NO_PERMISSION_TEXT.gatekeepers[form]
  return (
    <Panel>
      <PanelHead badge={<Icon className="h-[22px] w-[22px]">{I.lock}</Icon>} title={title} sub={NO_PERMISSION_TEXT.sub} onClose={onClose} />
      <div className={BODY}>
        <Note role="alert">{message}</Note>
      </div>
      <PanelFoot>
        <button type="button" onClick={onClose} className={SECONDARY_BTN}>{GATEKEEPER_FORMS_TEXT.close}</button>
      </PanelFoot>
    </Panel>
  )
}

export function NoPermissionSheet({ form }: { form: Form }) {
  const router = useRouter()
  const close = () => router.back()
  return <ChampionSheet onClose={close}><NoPermissionPanel form={form} onClose={close} /></ChampionSheet>
}

export function NoPermissionPage({ form }: { form: Form }) {
  const router = useRouter()
  return <PanelPage><NoPermissionPanel form={form} onClose={() => router.push(CHAMPION_GATEKEEPERS_PATH)} /></PanelPage>
}
