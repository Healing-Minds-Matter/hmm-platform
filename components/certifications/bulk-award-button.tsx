'use client'

// "Add to several people" (Story 10.5 Sc07): one type and date achieved, ticked
// for everyone who attended a training session. Each person is added on their
// own and the result for each is shown.
//
// The form's state and server action, shared by the Champion side panel
// (components/champion-gatekeepers/add-to-several.tsx, redesign step 4b) and
// the Super Admin one (super-admin/gatekeepers/bulk-award-sheet.tsx).

import { useActionState, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { expiryFor, type CertificateFormat } from '@/lib/certificates'
import { addCertificateToManyAction } from '@/actions/certificates'
import type { AwardableType } from '@/lib/certifications.server'

export type BulkPerson = { id: string; name: string; code: string | null; clubId: string | null; clubName: string | null }

/**
 * The form's state and the add-to-many action, shared by the Champion popup
 * above and the Super Admin side sheet. `initialClub` '' with `allClubs`
 * shows every club's Gatekeepers until a club is picked.
 */
export function useBulkAward({ people, types, clubs, initialClub, allClubs = false }: {
  people: BulkPerson[]
  types: AwardableType[]
  clubs?: { id: string; name: string }[]
  initialClub: string
  allClubs?: boolean
}) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(async (prev: Awaited<ReturnType<typeof addCertificateToManyAction>>, fd: FormData) => {
    const result = await addCertificateToManyAction(prev, fd)
    if (result?.done?.some(d => d.ok)) router.refresh()
    return result
  }, null)
  const onSubmit = useSubmitWithoutReset(formAction)
  const [typeId, setTypeId] = useState('')
  const [date, setDate] = useState('')
  const [format, setFormat] = useState<CertificateFormat>('physical')
  const [club, setClub] = useState(initialClub)
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const type = types.find(t => t.id === typeId)
  const expiry = type && date ? expiryFor(date, type.validity_value, type.validity_unit) : null
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return people.filter(p => (!clubs || (allClubs && !club) || p.clubId === club) && (!q || p.name.toLowerCase().includes(q) || (p.code ?? '').toLowerCase().includes(q)))
  }, [people, clubs, allClubs, club, search])
  const toggle = (id: string) => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const allShownPicked = shown.length > 0 && shown.every(p => picked.has(p.id))
  const setShown = (on: boolean) => setPicked(s => { const n = new Set(s); for (const p of shown) { if (on) n.add(p.id); else n.delete(p.id) } return n })
  const toggleAllShown = () => setShown(!allShownPicked)

  return {
    state, pending, onSubmit, typeId, setTypeId, date, setDate, format, setFormat, club, setClub,
    search, setSearch, picked, type, expiry, shown, toggle, allShownPicked, toggleAllShown, setShown,
  }
}
