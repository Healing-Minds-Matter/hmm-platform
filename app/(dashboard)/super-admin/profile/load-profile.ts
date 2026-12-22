import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginPath } from '@/lib/login-redirect.server'
import { syncProfileEmail } from '@/lib/email-sync.server'
import { groupAccessList, type AccessGroup, type AccessRow } from '@/lib/access-list'
import { loadDashboardKpis } from '@/lib/dashboard-kpis.server'
import { networkFigures, type Delegation, type NetworkFigures } from './profile-model'

export type ProfileScreenData = {
  profile: {
    full_name: string
    email: string
    phone: string | null
    role: string
    title: string | null
    preferred_language: string
    office_location: string | null
    created_at: string
  }
  pendingEmail: string | null
  activeClubCount: number | null
  /** undefined = could not be loaded; null = never changed. */
  passwordChangedAt: string | null | undefined
  /** null = could not be loaded. */
  delegations: Delegation[] | null
  /** null = could not be loaded. */
  access: AccessGroup[] | null
}

// The signed-in Super Admin's own profile, with the same queries as the old
// page. The role check stays here, on the server: anyone else is sent away.
export async function loadProfileScreen(): Promise<ProfileScreenData> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  // Pick up a confirmed email change before reading the profile below.
  await syncProfileEmail(user.id, user.email)

  const [profileRes, clubsRes, pwRes, delegationsRes, accessRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, email, phone, role, title, preferred_language, office_location, created_at')
      .eq('id', user.id)
      .single(),
    supabase.from('clubs').select('id', { count: 'exact', head: true }).eq('is_active', true),
    // Review Finding 13f: only the date, never the history itself.
    supabase.rpc('my_password_changed_at'),
    supabase
      .from('role_delegations')
      .select('starts_at, ends_at, ended_early_at, ended_reason, delegate:profiles!role_delegations_delegate_id_fkey(full_name, role)')
      .eq('delegator_id', user.id)
      .order('starts_at', { ascending: false }),
    // Sheet row 62: the effective permissions, never a fixed list.
    supabase.rpc('my_access_list'),
  ])

  const profile = profileRes.data
  if (!profile) redirect(await loginPath())
  if (profile.role !== 'super_admin') redirect(profile.role === 'champion' ? '/champion' : '/login')

  const delegations: Delegation[] | null = delegationsRes.error
    ? null
    : (delegationsRes.data ?? []).map(d => {
        const delegate = Array.isArray(d.delegate) ? d.delegate[0] : d.delegate
        return {
          starts_at: d.starts_at,
          ends_at: d.ends_at,
          ended_early_at: d.ended_early_at,
          ended_reason: d.ended_reason,
          delegate_name: delegate?.full_name ?? null,
          delegate_role: delegate?.role ?? null,
        }
      })

  return {
    profile,
    pendingEmail: user.new_email ?? null,
    activeClubCount: clubsRes.error ? null : clubsRes.count ?? 0,
    passwordChangedAt: pwRes.error ? undefined : ((pwRes.data as string | null) ?? null),
    delegations,
    access: accessRes.error ? null : groupAccessList((accessRes.data ?? []) as AccessRow[]),
  }
}

/**
 * The network figures for the first two cards (HMM-475): the Dashboard's own
 * read, with the signed-in user's client, so access rules apply as there.
 * Null = could not be loaded. Loaded apart from the rest of the page, so the
 * form never waits for it.
 */
export async function loadNetworkFigures(): Promise<NetworkFigures | null> {
  try {
    const kpis = await loadDashboardKpis(await createClient())
    // A failed clubs read comes back as no clubs at all: don't show it as 0.
    return kpis.clubs.total === 0 ? null : networkFigures(kpis)
  } catch {
    return null
  }
}
