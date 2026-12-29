-- Announcements for chosen people (Tech Lead review 28 Dec: W1, W2, W6).
--
-- W1: "chosen people only" is stored on the announcement (for_chosen_people),
--     not inferred from whether recipient rows exist. A post for chosen people
--     whose last recipient is deactivated or deleted now reaches nobody new,
--     instead of the whole club. save_announcement refuses "chosen" with
--     nobody picked.
-- W2: a Champion can only edit announcements for their current club, and a
--     club link they can't remove is refused (as save_event does).
-- W6: a Champion can pick another Champion in their club. Who may be picked
--     is checked by a narrow function, since a Champion's own access rules
--     hide the club's other Champions.
--
-- Safe for the code that's live today: the new save_announcement argument has
-- a default, so the old 12-argument call still works and behaves as before.

-- ── 1. The stored choice ──────────────────────────────────────────────────
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS for_chosen_people BOOLEAN NOT NULL DEFAULT false;

-- Existing posts with people picked are posts for chosen people. Not a real
-- edit, so updated_at is left alone.
ALTER TABLE public.announcements DISABLE TRIGGER trg_announcements_updated_at;
UPDATE public.announcements a SET for_chosen_people = true
WHERE NOT a.for_chosen_people
  AND EXISTS (SELECT 1 FROM public.announcement_recipients r WHERE r.announcement_id = a.id);
ALTER TABLE public.announcements ENABLE TRIGGER trg_announcements_updated_at;

-- ── 2. Who may be picked (W6) ─────────────────────────────────────────────
-- True for an active Champion or Gatekeeper in one of the clubs. A Champion
-- may only ask about their own club, so it reveals nothing about others.
CREATE OR REPLACE FUNCTION public.announcement_person_pickable(p_user_id UUID, p_club_ids UUID[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_active_user()
    AND public.current_user_role() IN ('super_admin', 'champion')
    AND (public.current_user_role() = 'super_admin' OR p_club_ids = ARRAY[public.current_user_club_id()])
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = p_user_id AND p.is_active
        AND p.role IN ('champion', 'gatekeeper')
        AND p.club_id = ANY (p_club_ids)
    )
$$;
REVOKE ALL ON FUNCTION public.announcement_person_pickable(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_person_pickable(UUID, UUID[]) TO authenticated;

DROP POLICY IF EXISTS "announcement_recipients: champion own" ON public.announcement_recipients;
CREATE POLICY "announcement_recipients: champion own" ON public.announcement_recipients
  FOR ALL TO authenticated
  USING (
    public.current_user_role() = 'champion'
    AND EXISTS (SELECT 1 FROM public.announcements a WHERE a.id = announcement_id AND a.created_by = auth.uid())
  )
  WITH CHECK (
    public.current_user_role() = 'champion'
    AND EXISTS (SELECT 1 FROM public.announcements a WHERE a.id = announcement_id AND a.created_by = auth.uid())
    AND public.announcement_person_pickable(user_id, ARRAY[public.current_user_club_id()])
  );

-- ── 3. Who it reaches (W1) ────────────────────────────────────────────────
-- Same as 20261112000004, except a post for chosen people reaches only the
-- people on its list, even when that list is empty.
CREATE OR REPLACE FUNCTION public.announcement_reaches_me(p_announcement_id UUID)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT public.is_active_user() AND (
    public.current_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1
      FROM public.announcements a
      WHERE a.id = p_announcement_id
        AND (
          (
            EXISTS (SELECT 1 FROM public.announcement_clubs ac
                    WHERE ac.announcement_id = a.id AND ac.club_id = public.current_user_club_id())
            AND (
              NOT a.for_chosen_people
              OR EXISTS (SELECT 1 FROM public.announcement_recipients r WHERE r.announcement_id = a.id AND r.user_id = auth.uid())
            )
          )
          OR (
            NOT EXISTS (SELECT 1 FROM public.announcement_clubs ac WHERE ac.announcement_id = a.id)
            AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = a.created_by AND p.role = 'super_admin')
            AND (
              a.is_all_clubs
              OR a.audience = 'all'
              OR (a.audience = 'champions' AND public.current_user_role() = 'champion')
              OR (a.audience = 'gatekeepers' AND public.current_user_role() = 'gatekeeper')
            )
          )
        )
    )
  );
$$;

-- ── 4. Saving (replaces the 12-argument version) ──────────────────────────
DROP FUNCTION IF EXISTS public.save_announcement(UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, public.announcement_priority, public.announcement_audience, public.announcement_status, BOOLEAN, BOOLEAN, UUID[], UUID[]);

CREATE OR REPLACE FUNCTION public.save_announcement(
  p_announcement_id UUID,
  p_title TEXT,
  p_body TEXT,
  p_publish_date TIMESTAMPTZ,
  p_expiry_date TIMESTAMPTZ,
  p_priority public.announcement_priority,
  p_audience public.announcement_audience,
  p_status public.announcement_status,
  p_is_pinned BOOLEAN,
  p_is_all_clubs BOOLEAN,
  p_club_ids UUID[],
  p_recipient_ids UUID[] DEFAULT NULL,
  p_for_chosen_people BOOLEAN DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id UUID := coalesce(p_announcement_id, gen_random_uuid());
  v_rows INTEGER;
  v_old_publish TIMESTAMPTZ;
  v_all BOOLEAN := p_audience = 'specific_clubs' AND p_is_all_clubs;
  v_club_ids UUID[] := CASE
    WHEN p_audience = 'specific_clubs' AND NOT p_is_all_clubs THEN coalesce(p_club_ids, '{}')
    ELSE '{}'::UUID[]
  END;
  v_people UUID[] := CASE
    WHEN p_audience = 'specific_clubs' AND NOT p_is_all_clubs THEN p_recipient_ids
    ELSE '{}'::UUID[]
  END;
  v_chosen BOOLEAN;
BEGIN
  -- Chosen people only (W1). NULL from an older form: as before, picks mean
  -- chosen people; no list sent keeps what the announcement already has.
  IF p_audience <> 'specific_clubs' OR p_is_all_clubs THEN
    v_chosen := false;
  ELSIF p_for_chosen_people IS NOT NULL THEN
    v_chosen := p_for_chosen_people;
  ELSIF v_people IS NOT NULL THEN
    v_chosen := cardinality(v_people) > 0;
  ELSE
    SELECT coalesce(a.for_chosen_people, false) INTO v_chosen FROM public.announcements a WHERE a.id = p_announcement_id;
    v_chosen := coalesce(v_chosen, false);
  END IF;
  IF NOT v_chosen THEN
    v_people := '{}'::UUID[];
  ELSIF v_people IS NOT NULL AND cardinality(v_people) = 0 THEN
    RAISE EXCEPTION 'Pick at least one person, or choose Everyone.' USING ERRCODE = '23514';
  END IF;

  IF public.current_user_role() = 'champion' THEN
    IF p_audience <> 'specific_clubs' OR v_all OR v_club_ids <> ARRAY[public.current_user_club_id()] THEN
      RAISE EXCEPTION 'You can only post announcements to your own club.' USING ERRCODE = '42501';
    END IF;
    IF NOT public.cert_can('publish_club_announcements') THEN
      RAISE EXCEPTION 'You don''t have permission to publish announcements.' USING ERRCODE = '42501';
    END IF;
    -- W2: a Champion edits only announcements for their current club. After
    -- a move, their old club's announcements are read-only to them.
    IF p_announcement_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.announcement_clubs ac
      WHERE ac.announcement_id = p_announcement_id AND ac.club_id IS DISTINCT FROM public.current_user_club_id()
    ) THEN
      RAISE EXCEPTION 'You can only edit announcements for your own club.' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF p_audience = 'specific_clubs' AND NOT v_all AND cardinality(v_club_ids) = 0 THEN
    RAISE EXCEPTION 'Please choose at least one club.' USING ERRCODE = '23514';
  END IF;
  IF p_expiry_date IS NOT NULL AND p_expiry_date <= p_publish_date THEN
    RAISE EXCEPTION 'The expiry date and time must be after the publication date and time.' USING ERRCODE = '23514';
  END IF;

  -- Everyone picked must be an active Champion or Gatekeeper in a chosen club.
  IF v_people IS NOT NULL AND EXISTS (
    SELECT 1 FROM unnest(v_people) AS u(id)
    WHERE NOT public.announcement_person_pickable(u.id, v_club_ids)
  ) THEN
    RAISE EXCEPTION 'Everyone you pick must be an active Champion or Gatekeeper in one of the chosen clubs.' USING ERRCODE = '23514';
  END IF;

  IF p_announcement_id IS NOT NULL THEN
    SELECT publish_date INTO v_old_publish FROM public.announcements WHERE id = p_announcement_id;
  END IF;
  -- A newly set publication time can't be in the past (a few minutes' grace
  -- for "Publish now" and clock differences). An unchanged one is left alone.
  IF p_publish_date IS DISTINCT FROM v_old_publish AND p_publish_date < now() - interval '5 minutes' THEN
    RAISE EXCEPTION 'The publication time must be later than now.' USING ERRCODE = '23514';
  END IF;

  IF p_announcement_id IS NULL THEN
    INSERT INTO public.announcements (
      id, title, body, publish_date, expiry_date, priority, audience, status,
      is_pinned, is_all_clubs, club_id, created_by, for_chosen_people
    ) VALUES (
      v_id, p_title, p_body, p_publish_date, p_expiry_date, p_priority, p_audience, p_status,
      p_is_pinned, v_all, NULL, auth.uid(), v_chosen
    );
  ELSE
    UPDATE public.announcements SET
      title = p_title, body = p_body, publish_date = p_publish_date, expiry_date = p_expiry_date,
      priority = p_priority, audience = p_audience, status = p_status, is_pinned = p_is_pinned,
      is_all_clubs = v_all, club_id = NULL, for_chosen_people = v_chosen
    WHERE id = p_announcement_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RAISE EXCEPTION 'Announcement not found, or you do not have permission to edit it.' USING ERRCODE = '42501';
    END IF;
  END IF;

  DELETE FROM public.announcement_clubs
  WHERE announcement_id = v_id AND NOT (club_id = ANY (v_club_ids));

  INSERT INTO public.announcement_clubs (announcement_id, club_id)
  SELECT v_id, c FROM unnest(v_club_ids) AS c
  ON CONFLICT DO NOTHING;

  IF v_people IS NOT NULL THEN
    DELETE FROM public.announcement_recipients
    WHERE announcement_id = v_id AND NOT (user_id = ANY (v_people));
    INSERT INTO public.announcement_recipients (announcement_id, user_id)
    SELECT DISTINCT v_id, u FROM unnest(v_people) AS u
    ON CONFLICT DO NOTHING;
  END IF;

  -- W2, as save_event does: a club link the caller couldn't remove means
  -- they tried to change clubs they don't manage.
  IF EXISTS (
    SELECT 1 FROM public.announcement_clubs WHERE announcement_id = v_id AND NOT (club_id = ANY (v_club_ids))
  ) THEN
    RAISE EXCEPTION 'You can only edit announcements for your own club.' USING ERRCODE = '42501';
  END IF;

  RETURN v_id;
END;
$$;


REVOKE ALL ON FUNCTION public.save_announcement(UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, public.announcement_priority, public.announcement_audience, public.announcement_status, BOOLEAN, BOOLEAN, UUID[], UUID[], BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_announcement(UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, public.announcement_priority, public.announcement_audience, public.announcement_status, BOOLEAN, BOOLEAN, UUID[], UUID[], BOOLEAN) TO authenticated;
