'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { addGroupMemberAction } from '@/actions/permissions'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { CONTROL, Icon } from '@/components/hmm/ui'
import { BTN_P, P } from '../../perm-ui'
import { SAVED, saveWith } from '../../permissions-view'

interface UserOption {
  id: string
  full_name: string
  role: string
}

export function GroupMemberAddForm({ groupId, availableUsers }: { groupId: string; availableUsers: UserOption[] }) {
  const [isPending, startTransition] = useTransition()
  const [picked, setPicked] = useState('')
  const [error, setError] = useState<string | null>(null)
  const showSaved = useSavedMessage()

  if (availableUsers.length === 0) {
    return <p className="m-0 text-[13px] text-hmm-muted">All active Champions and Gatekeepers are already members.</p>
  }

  const champions = availableUsers.filter(u => u.role === 'champion')
  const gatekeepers = availableUsers.filter(u => u.role === 'gatekeeper')

  // onSubmit, not action: React empties a form after its action, even when
  // the save failed, and the person chosen would be lost.
  function add(e: FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      const failure = await saveWith(addGroupMemberAction, { group_id: groupId, user_id: picked }, () => showSaved(SAVED.memberAdded))
      // Not added: keep the person chosen, so it can be tried again.
      if (failure) setError(failure.error)
      else setPicked('')
    })
  }

  return (
    <form onSubmit={add} className="flex flex-wrap gap-2 max-sm:flex-col">
      <input type="hidden" name="group_id" value={groupId} />
      <label htmlFor="add-member" className="sr-only">Add a member</label>
      <select
        id="add-member"
        name="user_id"
        required
        value={picked}
        onChange={e => { setPicked(e.target.value); setError(null) }}
        aria-describedby={error ? 'add-member-error' : undefined}
        className={`${CONTROL} h-10 min-w-0 flex-1 px-3`}
      >
        <option value="">Add a member…</option>
        {champions.length > 0 && <optgroup label="Champions">{champions.map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}</optgroup>}
        {gatekeepers.length > 0 && <optgroup label="Gatekeepers">{gatekeepers.map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}</optgroup>}
      </select>
      <button type="submit" disabled={isPending || !picked} className={BTN_P}>
        <Icon className="h-4 w-4">{P.plus}</Icon>{isPending ? 'Adding…' : 'Add'}
      </button>
      {error && <p id="add-member-error" role="alert" className="m-0 w-full text-[12px] leading-4 text-hmm-err">{error}</p>}
    </form>
  )
}
