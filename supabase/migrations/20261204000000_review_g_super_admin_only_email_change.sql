-- Release Readiness row G (follows Review Finding 2, HMM-407; Jira HMM-451):
-- a Champion could still change a Gatekeeper's sign-in email before that
-- Gatekeeper first signed in. Once the new address confirmed, the account's
-- set-password link went there, so a Champion could point a new Gatekeeper's
-- account at an address they control.
--
-- Rules after this migration:
--   * A sign-in email change for someone else (email_change_requests) may be
--     started and confirmed only by an active Super Admin — whether or not
--     the account has been signed into. (Champions used to be allowed before
--     first sign-in.)
--   * Set-password links (account_setup_invites) are unchanged: an active
--     Champion of the Gatekeeper's own club may still send one, to the
--     account's own address, while it has never been signed into
--     (can_manage_account_sign_in, as before).
--   * Champion email-change requests still waiting to be confirmed are
--     cancelled, so their links stop working. (The confirm-time check below
--     would refuse them anyway; cancelling makes the link say "invalid".)
--
-- Safe for the code that is live now: a Champion's email change is refused
-- by the database with 42501, which the current server shows as "Could not
-- start the email change". Super Admin email changes are unaffected.

-- May p_actor change p_target's sign-in email? Active Super Admins only.
CREATE OR REPLACE FUNCTION public.can_change_account_email(p_actor uuid, p_target uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles a
    JOIN public.profiles t ON t.id = p_target
    WHERE a.id = p_actor
      AND public.account_is_active(a.id)
      AND a.role = 'super_admin'
  )
$$;
REVOKE ALL ON FUNCTION public.can_change_account_email(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_change_account_email(uuid, uuid) TO service_role;

-- Checked when a request is created and again when it is confirmed (the
-- requester may have been deactivated since).
CREATE OR REPLACE FUNCTION public.guard_email_change_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR (OLD.confirmed_at IS NULL AND NEW.confirmed_at IS NOT NULL) THEN
    IF NEW.requested_by IS NULL OR NOT public.can_change_account_email(NEW.requested_by, NEW.user_id) THEN
      RAISE EXCEPTION 'Only a Super Admin can change this sign-in email.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_email_change_request() FROM PUBLIC, anon, authenticated;

-- Pending requests started by a Champion stop working.
UPDATE public.email_change_requests r
SET cancelled_at = now()
FROM public.profiles p
WHERE p.id = r.requested_by
  AND p.role = 'champion'
  AND r.confirmed_at IS NULL
  AND r.cancelled_at IS NULL;
