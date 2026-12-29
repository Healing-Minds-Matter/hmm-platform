import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Tech Lead review W1, W2, W6. The rules are SQL, so this checks the migration.
const SQL = readFileSync('supabase/migrations/20261230000002_announcements_for_chosen_people.sql', 'utf8')
const reach = SQL.slice(SQL.indexOf('FUNCTION public.announcement_reaches_me'), SQL.indexOf('-- ── 4.'))
const save = SQL.slice(SQL.indexOf('CREATE OR REPLACE FUNCTION public.save_announcement('))

describe('announcements for chosen people', () => {
  it('W1: stores the choice and backfills posts that already have people', () => {
    expect(SQL).toMatch(/ADD COLUMN IF NOT EXISTS for_chosen_people BOOLEAN NOT NULL DEFAULT false/)
    expect(SQL).toMatch(/UPDATE public\.announcements a SET for_chosen_people = true[\s\S]*FROM public\.announcement_recipients r/)
  })

  it('W1: a post for chosen people reaches only its list, even an empty one', () => {
    expect(reach).toMatch(/NOT a\.for_chosen_people\s+OR EXISTS \(SELECT 1 FROM public\.announcement_recipients r WHERE r\.announcement_id = a\.id AND r\.user_id = auth\.uid\(\)\)/)
    expect(reach).not.toMatch(/NOT EXISTS \(SELECT 1 FROM public\.announcement_recipients/)
  })

  it('W1: saving "chosen" with nobody is refused, and the choice is stored', () => {
    expect(save).toMatch(/p_for_chosen_people BOOLEAN DEFAULT NULL/)
    expect(save).toMatch(/RAISE EXCEPTION 'Pick at least one person, or choose Everyone\.'/)
    expect(save).toMatch(/for_chosen_people = v_chosen/)
  })

  it('W2: a Champion edits only their current club’s announcements; leftover clubs are refused', () => {
    expect(save).toMatch(/ac\.club_id IS DISTINCT FROM public\.current_user_club_id\(\)[\s\S]*'You can only edit announcements for your own club\.'/)
    expect(save).toMatch(/FROM public\.announcement_clubs WHERE announcement_id = v_id AND NOT \(club_id = ANY \(v_club_ids\)\)\s+\) THEN\s+RAISE EXCEPTION 'You can only edit announcements for your own club\.'/)
  })

  it('W6: who can be picked is checked by a narrow function, limited to a Champion’s own club', () => {
    expect(save).toMatch(/WHERE NOT public\.announcement_person_pickable\(u\.id, v_club_ids\)/)
    expect(SQL).toMatch(/public\.current_user_role\(\) = 'super_admin' OR p_club_ids = ARRAY\[public\.current_user_club_id\(\)\]/)
    expect(SQL).toMatch(/AND public\.announcement_person_pickable\(user_id, ARRAY\[public\.current_user_club_id\(\)\]\)/)
    expect(SQL).toMatch(/REVOKE ALL ON FUNCTION public\.announcement_person_pickable\(UUID, UUID\[\]\) FROM PUBLIC, anon/)
  })

  it('the old 12-argument call still works (the new argument has a default)', () => {
    expect(SQL).toMatch(/DROP FUNCTION IF EXISTS public\.save_announcement\(UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, public\.announcement_priority, public\.announcement_audience, public\.announcement_status, BOOLEAN, BOOLEAN, UUID\[\], UUID\[\]\);/)
    expect(SQL).toMatch(/GRANT EXECUTE ON FUNCTION public\.save_announcement\([^)]*UUID\[\], UUID\[\], BOOLEAN\) TO authenticated/)
  })
})
