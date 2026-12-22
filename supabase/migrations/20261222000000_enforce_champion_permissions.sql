-- HMM-544: the Champion permissions on the Permissions screen now apply in the
-- database too, as a second lock behind the server actions:
--   * edit_gatekeeper_profiles: changing a Gatekeeper's details
--   * deactivate_gatekeepers:   deactivating AND reactivating a Gatekeeper
--   * schedule_qpr_sessions:    creating, editing and cancelling every Champion event
-- cert_can() resolves them: individual exception > group (deny wins) > role
-- default, plus an active delegation; nothing set means no access.
--
-- manage_gatekeepers_add and bulk_import_gatekeepers can't be enforced here:
-- accounts are created by trusted server code (service role), which checks
-- them first (lib/auth/permissions.server.ts).
--
-- Not affected: Super Admins, trusted server code, people editing their own
-- profile (the mobile app), and who can READ events or profiles.
-- Safe for the code live on main while the Champion defaults are on.

-- ── 1. Gatekeeper changes made by a Champion ──────────────────────────────
-- Same function as 20261112000002, plus the two permission checks in the
-- Champion branch.
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_role    public.user_role := public.current_user_role();
  v_safe    text[] := ARRAY['full_name', 'phone', 'title', 'preferred_language', 'office_location', 'avatar_url', 'updated_at', 'version'];
  v_status  text[] := ARRAY['is_active', 'deactivation_reason', 'deactivated_club_id'];
  v_upkeep  text[] := ARRAY['updated_at', 'version'];  -- set by triggers, not by the person
  v_champion_on_gatekeeper boolean := false;
  v_allowed text[];
  v_changed text[];
  v_refused text[];
BEGIN
  IF public.cert_is_system() OR public.cert_syncing() THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(array_agg(n.key), '{}') INTO v_changed
  FROM jsonb_each(to_jsonb(NEW)) n
  WHERE n.value IS DISTINCT FROM to_jsonb(OLD) -> n.key;

  IF v_role = 'super_admin' THEN
    v_allowed := (SELECT array_agg(k) FROM jsonb_object_keys(to_jsonb(NEW)) k WHERE k NOT IN ('id', 'created_at', 'email'));
  ELSIF v_role = 'champion' AND NEW.id <> auth.uid() AND OLD.role = 'gatekeeper' THEN
    v_champion_on_gatekeeper := true;
    v_allowed := v_safe || v_status;
  ELSE
    v_allowed := v_safe;
  END IF;

  SELECT coalesce(array_agg(c), '{}') INTO v_refused FROM unnest(v_changed) c WHERE c <> ALL (v_allowed);
  IF cardinality(v_refused) > 0 THEN
    RAISE EXCEPTION 'You can’t change: %', array_to_string(v_refused, ', ') USING ERRCODE = '42501';
  END IF;

  -- A change of status needs the deactivate permission, any other change the
  -- edit permission; a request that does both needs both.
  IF v_champion_on_gatekeeper THEN
    IF v_changed && v_status AND NOT public.cert_can('deactivate_gatekeepers') THEN
      RAISE EXCEPTION 'You don''t have permission to deactivate or reactivate Gatekeepers.' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM unnest(v_changed) c WHERE c <> ALL (v_status || v_upkeep))
       AND NOT public.cert_can('edit_gatekeeper_profiles') THEN
      RAISE EXCEPTION 'You don''t have permission to edit Gatekeepers.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF 'avatar_url' = ANY (v_changed) AND NEW.avatar_url IS NOT NULL
     AND position(('/storage/v1/object/public/avatars/' || NEW.id::text || '/') IN NEW.avatar_url) = 0 THEN
    RAISE EXCEPTION 'The profile picture must be uploaded to your own profile.' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_profile_update() FROM PUBLIC, anon, authenticated;

-- ── 2. Champion events ────────────────────────────────────────────────────
-- The rules of 20261030000000 plus the permission. Read policies don't change.
DROP POLICY IF EXISTS "events: champion insert" ON public.events;
CREATE POLICY "events: champion insert"
  ON public.events FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() = 'champion'
    AND created_by = auth.uid()
    AND NOT is_all_clubs
    AND (club_id IS NULL OR club_id = public.current_user_club_id())
    AND public.cert_can('schedule_qpr_sessions')
  );

-- The permission is in WITH CHECK, not USING, so a refusal is an error rather
-- than an update that silently changes nothing.
DROP POLICY IF EXISTS "events: champion update own club-only events" ON public.events;
CREATE POLICY "events: champion update own club-only events"
  ON public.events FOR UPDATE TO authenticated
  USING (public.champion_can_manage_event(id))
  WITH CHECK (
    public.current_user_role() = 'champion'
    AND created_by = auth.uid()
    AND NOT is_all_clubs
    AND (club_id IS NULL OR club_id = public.current_user_club_id())
    AND public.cert_can('schedule_qpr_sessions')
  );

DROP POLICY IF EXISTS "event_clubs: champion link own club on own new event" ON public.event_clubs;
CREATE POLICY "event_clubs: champion link own club on own new event"
  ON public.event_clubs FOR INSERT TO authenticated
  WITH CHECK (
    public.champion_can_link_event(event_id, club_id)
    AND public.cert_can('schedule_qpr_sessions')
  );

-- ── 3. Champion default and labels ────────────────────────────────────────
-- CSV import stays available to Champions (decided 2026-12-22). It is already
-- on in the live database; this makes a fresh database match.
INSERT INTO public.permissions (role, permission, is_enabled)
VALUES ('champion', 'bulk_import_gatekeepers', true)
ON CONFLICT (role, permission) DO UPDATE SET is_enabled = true
WHERE public.permissions.is_enabled IS DISTINCT FROM true;

-- Display text only: the keys are stored names shared with the mobile app.
UPDATE public.permission_catalog
SET label = 'Schedule Events',
    description = 'Allows Champions to create, edit and cancel events for their own club, whatever the event type.'
WHERE key = 'schedule_qpr_sessions';

UPDATE public.permission_catalog
SET description = 'Allows Champions to register many Gatekeepers at once from a CSV file.'
WHERE key = 'bulk_import_gatekeepers';

UPDATE public.permission_catalog
SET description = 'Allows Champions to deactivate and reactivate Gatekeepers in their club.'
WHERE key = 'deactivate_gatekeepers';
