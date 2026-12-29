import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginPath } from '@/lib/login-redirect.server'
import { groupAccessList, type AccessGroup, type AccessRow } from '@/lib/access-list'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { personCertStatus, type CurrentCert } from '@/lib/cert-summary'
import type { PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'

export type ChampionProfileData = {
  userId: string
  profile: {
    full_name: string
    email: string
    phone: string | null
    title: string | null
    preferred_language: string
    office_location: string | null
    created_at: string
  }
  clubName: string | null
  /** null = never changed (or the date couldn't be read, as before). */
  passwordChangedAt: string | null
  access: AccessGroup[]
  myCerts: CurrentCert[]
  myCertStatus: PersonCertStatus
  /** Certificate types by id, for the code chips. */
  types: Map<string, { code: string; name: string; status: string }>
  /** Active Gatekeepers in the Champion's club; null without a club or when it couldn't be read. */
  activeGatekeepers: number | null
}

// The signed-in Champion's own profile, with the same reads as before and
// the user's own client only (no admin client). Anyone else is sent away.
export async function loadChampionProfile(): Promise<ChampionProfileData> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const [{ data: profile }, { data: passwordChangedAt }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, title, preferred_language, office_location, club_id, created_at, clubs!profiles_club_id_fkey(name)')
      .eq('id', user.id)
      .single(),
    // Review Finding 13f: only the date, never the history itself.
    supabase.rpc('my_password_changed_at'),
  ])

  if (!profile) redirect(await loginPath())
  if (profile.role !== 'champion') redirect('/super-admin')

  const [summary, { data: accessRows }, gatekeepers] = await Promise.all([
    loadCertSummary(supabase),
    // Sheet row 62: generated from the user's effective permissions (role
    // default, exception, group and delegation — my_access_list()), with the
    // Permissions screens' labels. Never a hard-coded list.
    supabase.rpc('my_access_list'),
    // The same count as the Champion dashboard's "active Gatekeepers".
    profile.club_id
      ? supabase.from('profiles').select('id', { count: 'exact', head: true })
        .eq('club_id', profile.club_id).eq('role', 'gatekeeper').eq('is_active', true)
      : Promise.resolve(null),
  ])

  const myCerts = summary.byHolder.get(user.id) ?? []
  const club = (Array.isArray(profile.clubs) ? profile.clubs[0] : profile.clubs) as { name: string } | null

  return {
    userId: user.id,
    profile: {
      full_name: profile.full_name,
      email: profile.email,
      phone: profile.phone,
      title: profile.title,
      preferred_language: profile.preferred_language,
      office_location: profile.office_location,
      created_at: profile.created_at,
    },
    clubName: club?.name ?? null,
    passwordChangedAt: (passwordChangedAt as string | null) ?? null,
    access: groupAccessList((accessRows ?? []) as AccessRow[]),
    myCerts,
    myCertStatus: personCertStatus(true, myCerts),
    types: new Map(summary.types.map(t => [t.id, t])),
    activeGatekeepers: gatekeepers && !gatekeepers.error ? gatekeepers.count ?? 0 : null,
  }
}
