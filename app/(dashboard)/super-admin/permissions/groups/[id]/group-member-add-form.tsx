'use client'

import { useState, useTransition } from 'react'
import { addGroupMemberAction } from '@/actions/permissions'
import { CONTROL, Icon } from '@/components/hmm/ui'
import { BTN_P, P } from '../../perm-ui'

interface UserOption {
  id: string
  full_name: string
  role: string
}

export function GroupMemberAddForm({ groupId, availableUsers }: { groupId: string; availableUsers: UserOption[] }) {
  const [isPending, startTransition] = useTransition()
  const [picked, setPicked] = useState('')

  if (availableUsers.length === 0) {
    return <p className="m-0 text-[13px] text-hmm-muted">All active Champions and Gatekeepers are already members.</p>
  }

  const champions = availableUsers.filter(u => u.role === 'champion')
  const gatekeepers = availableUsers.filter(u => u.role === 'gatekeeper')

  return (
    <form
      action={fd => startTransition(async () => { await addGroupMemberAction(fd); setPicked('') })}
      className="flex gap-2 max-sm:flex-col"
    >
      <input type="hidden" name="group_id" value={groupId} />
      <label htmlFor="add-member" className="sr-only">Add a member</label>
      <select
        id="add-member"
        name="user_id"
        required
        value={picked}
        onChange={e => setPicked(e.target.value)}
        className={`${CONTROL} h-10 min-w-0 flex-1 px-3`}
      >
        <option value="">Add a member…</option>
        {champions.length > 0 && <optgroup label="Champions">{champions.map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}</optgroup>}
        {gatekeepers.length > 0 && <optgroup label="Gatekeepers">{gatekeepers.map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}</optgroup>}
      </select>
      <button type="submit" disabled={isPending || !picked} className={BTN_P}>
        <Icon className="h-4 w-4">{P.plus}</Icon>{isPending ? 'Adding…' : 'Add'}
      </button>
    </form>
  )
}
