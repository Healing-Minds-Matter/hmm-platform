import { isCronRequestAuthorized } from '@/lib/cron-auth.server'
import { logDelegationTimeEvents } from '@/lib/delegations.server'

// Story 9.4 Scenario 05: daily, record delegations that started or expired
// since the last run (Permissions → Audit History). Called by Vercel Cron
// (vercel.json), which sends "Authorization: Bearer <CRON_SECRET>". Without
// CRON_SECRET set, nothing runs. Logging only: access follows the dates.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!isCronRequestAuthorized(request.headers.get('authorization'))) {
    return new Response('Unauthorized', { status: 401 })
  }
  try {
    return Response.json(await logDelegationTimeEvents())
  } catch (error) {
    console.error('[delegation-events]', error instanceof Error ? error.message : error)
    return new Response('Delegation logging failed', { status: 500 })
  }
}
