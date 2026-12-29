-- HMM-633: the Champion dashboard's "Not logged in" card looked up each
-- Gatekeeper's sign-in one by one with the service-role key, and treated a
-- failed lookup as "not logged in". This gives the same facts for a whole
-- club in one read.
--
-- For the club asked about: each active Gatekeeper (Gatekeepers only, so a
-- Champion never sees a co-Champion's sign-in times), their role,
-- when they last signed in (auth.users.last_sign_in_at, null = never) and
-- whether they ever have. Only the id and sign-in facts: names and emails
-- still come from profiles under the caller's own access rules.
--
-- SECURITY DEFINER because auth.users can't be read by signed-in users. Only
-- an active Super Admin, or an active Champion of that club, may ask
-- (current_user_role() / current_user_club_id() are null for an inactive
-- account or club); anyone else gets an error rather than an empty list, so
-- a refusal is never read as "everyone has signed in".
--
-- Safe for the code that is live now: a new function, nothing else changes.
CREATE OR REPLACE FUNCTION public.club_sign_in_status(p_club_id uuid)
RETURNS TABLE (member_id uuid, member_role public.user_role, last_sign_in_at timestamptz, has_signed_in boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_club_id IS NULL OR NOT (
    public.current_user_role() = 'super_admin'
    OR (public.current_user_role() = 'champion' AND public.current_user_club_id() = p_club_id)
  ) THEN
    RAISE EXCEPTION 'Not allowed to read this club''s sign-in status' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT p.id, p.role, u.last_sign_in_at, u.last_sign_in_at IS NOT NULL
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE p.club_id = p_club_id
      AND p.is_active
      AND p.role = 'gatekeeper';
END;
$$;

REVOKE ALL ON FUNCTION public.club_sign_in_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.club_sign_in_status(uuid) TO authenticated;
