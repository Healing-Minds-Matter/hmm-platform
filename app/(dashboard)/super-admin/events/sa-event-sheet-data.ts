import { createClient } from '@/lib/supabase/server'
import { loadEventForEdit, type EditEventProps } from './load-event-for-edit'
import type { SheetClub } from './sa-event-sheet-form'

// Data for the redesigned New / Edit event sheets (HMM-334). Same rules as
// today: New offers active clubs; Edit (via loadEventForEdit, shared with
// the Champion portal and unchanged) also keeps an inactive club the event is
// already linked to. Adds each club's district for the grouped club picker.

async function districtsById(): Promise<Record<string, string | null>> {
  const supabase = await createClient()
  const { data } = await supabase.from('clubs').select('id, district')
  return Object.fromEntries((data ?? []).map(c => [c.id as string, (c.district as string | null) ?? null]))
}

export async function loadNewEventClubs(): Promise<SheetClub[]> {
  const supabase = await createClient()
  const { data } = await supabase.from('clubs').select('id, name, district').eq('is_active', true).order('name')
  return (data ?? []).map(c => ({ id: c.id, name: c.name, district: c.district ?? null }))
}

export async function loadEditEvent(id: string, userId: string): Promise<(Omit<EditEventProps, 'clubs'> & { clubs: SheetClub[] }) | null> {
  const props = await loadEventForEdit(id, userId)
  // The Super Admin pages only; a Champion account gets ownClub and no club list.
  if (!props || !props.clubs) return null
  const districts = await districtsById()
  return { ...props, clubs: props.clubs.map(c => ({ ...c, district: districts[c.id] ?? null })) }
}
