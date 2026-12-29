-- HMM-564: a Champion could read a Super Admin's draft and scheduled
-- announcements in full when they were addressed to the Champion's club,
-- because "announcements: champion read" let a Champion read every
-- announcement linked to their club, whatever its status.
--
-- Now a Champion reads:
--   * their own announcements (any status), to manage them;
--   * announcements linked to their club once published and live or past
--     (publish_date reached), so expired ones stay in their history;
--   * published, active announcements that reach them (unchanged).
-- Someone else's draft or scheduled announcement stays hidden until it goes
-- live. announcement_visible_to_me() mirrors the read policies (Security
-- Finding 7; deleted rows hidden since 20261112000008), so it changes in step.
--
-- Safe for the code currently live: it only narrows what Champions can read.

DROP POLICY IF EXISTS "announcements: champion read" ON public.announcements;
CREATE POLICY "announcements: champion read"
  ON public.announcements FOR SELECT TO authenticated
  USING (
    public.current_user_role() = 'champion'
    AND (
      created_by = auth.uid()
      OR (
        public.announcement_linked_to_my_club(id)
        AND status = 'published'
        AND NOW() >= publish_date
      )
      OR (
        status = 'published'
        AND NOW() >= publish_date
        AND (expiry_date IS NULL OR NOW() < expiry_date)
        AND public.announcement_reaches_me(id)
      )
    )
  );

CREATE OR REPLACE FUNCTION public.announcement_visible_to_me(p_announcement_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_active_user() AND EXISTS (
    SELECT 1 FROM public.announcements a
    WHERE a.id = p_announcement_id
      AND a.deleted_at IS NULL
      AND (
        public.current_user_role() = 'super_admin'
        OR (
          public.current_user_role() = 'champion'
          AND (
            a.created_by = auth.uid()
            OR (public.announcement_linked_to_my_club(a.id)
                AND a.status = 'published' AND now() >= a.publish_date)
            OR (a.status = 'published' AND now() >= a.publish_date
                AND (a.expiry_date IS NULL OR now() < a.expiry_date)
                AND public.announcement_reaches_me(a.id))
          )
        )
        OR (
          public.current_user_role() = 'gatekeeper'
          AND a.status = 'published' AND now() >= a.publish_date
          AND (a.expiry_date IS NULL OR now() < a.expiry_date)
          AND public.announcement_reaches_me(a.id)
        )
      )
  )
$$;
REVOKE ALL ON FUNCTION public.announcement_visible_to_me(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_visible_to_me(uuid) TO authenticated;
