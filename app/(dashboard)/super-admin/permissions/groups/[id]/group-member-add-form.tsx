'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { addGroupMemberAction, searchGroupCandidatesAction } from '@/actions/permissions'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { Icon } from '@/components/hmm/ui'
import type { PickerPerson } from '@/lib/permission-form-view'
import { BTN_P, P } from '../../perm-ui'
import { SAVED, saveWith } from '../../permissions-view'
import { PersonPicker } from '../../person-picker'

// HMM-632: the person is found by searching on the server as you type (the
// first 25 matches who aren't members yet), not from a list of everyone.
export function GroupMemberAddForm({ groupId, anyoneToAdd }: { groupId: string; anyoneToAdd: boolean }) {
  const [isPending, startTransition] = useTransition()
  const [picked, setPicked] = useState<PickerPerson | null>(null)
  const [error, setError] = useState<string | null>(null)
  const showSaved = useSavedMessage()

  if (!anyoneToAdd) {
    return <p className="m-0 text-[13px] text-hmm-muted">All active Champions and Gatekeepers are already members.</p>
  }

  // onSubmit, not action: React empties a form after its action, even when
  // the save failed, and the person chosen would be lost.
  function add(e: FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      const failure = await saveWith(addGroupMemberAction, { group_id: groupId, user_id: picked?.id ?? '' }, () => showSaved(SAVED.memberAdded))
      // Not added: keep the person chosen, so it can be tried again.
      if (failure) setError(failure.error)
      else setPicked(null)
    })
  }

  return (
    <form onSubmit={add} className="flex flex-wrap gap-2 max-sm:flex-col">
      <input type="hidden" name="group_id" value={groupId} />
      <div className="min-w-0 flex-1">
        <PersonPicker
          name="user_id"
          label="Add a member"
          placeholder="Add a member…"
          hideLabel
          search={query => searchGroupCandidatesAction(groupId, query)}
          value={picked}
          onChange={person => { setPicked(person); setError(null) }}
        />
      </div>
      <button type="submit" disabled={isPending || !picked} className={BTN_P}>
        <Icon className="h-4 w-4">{P.plus}</Icon>{isPending ? 'Adding…' : 'Add'}
      </button>
      {error && <p id="add-member-error" role="alert" className="m-0 w-full text-[12px] leading-4 text-hmm-err">{error}</p>}
    </form>
  )
}
