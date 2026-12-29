'use client'

// A champion's effective permissions (Story 9.0 Sc07), opened from the
// champion page (portal redesign, Dec 2026): a side sheet like Edit Champion,
// or a card when opened directly. Same data and table as before.

import { useRouter } from 'next/navigation'
import { EffectivePermissionsTable, type EffectiveRow } from '@/app/(dashboard)/super-admin/permissions/effective/effective-permissions-table'
import { StatusPill } from '../../../clubs/club-quick-view'
import { BTN_SECONDARY, Icon, SI, Sheet, SheetFooter, SheetHeader } from '../../../clubs/club-sheet'

interface Champion {
  id: string
  full_name: string
  is_active: boolean
}

export function ChampionPermissionsCard({
  champion,
  rows,
  error,
  onClose,
}: {
  champion: Champion
  rows: EffectiveRow[]
  error?: string
  onClose?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`/super-admin/champions/${champion.id}`))

  return (
    <Sheet>
      <SheetHeader
        badge={<Icon className="h-[22px] w-[22px]">{SI.key}</Icon>}
        badgeMuted={!champion.is_active}
        title={`Permissions — ${champion.full_name}`}
        sub="Effective result and which layer decided it."
        extra={<StatusPill active={champion.is_active} inactiveLabel="Inactive" />}
        onClose={close}
      />

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5 max-sm:px-4">
        <p className="m-0 flex items-start gap-2 text-[12.5px] text-hmm-muted">
          <Icon className="mt-px h-[15px] w-[15px] flex-none">{SI.info}</Icon>
          Individual overrides Group, which overrides Role Default.
        </p>
        {error ? (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
            <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
            <span>Could not resolve this champion&apos;s permissions: {error}</span>
          </div>
        ) : (
          <EffectivePermissionsTable rows={rows} roleName="Champion" theme="hmm" />
        )}
      </div>

      <SheetFooter hint="Read-only. Change permissions under Settings → Permissions.">
        <button type="button" onClick={close} className={BTN_SECONDARY}>Close</button>
      </SheetFooter>
    </Sheet>
  )
}
