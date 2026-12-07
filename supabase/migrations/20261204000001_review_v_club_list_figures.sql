-- Release Readiness row V (follows HMM-442; Jira HMM-457): the Super Admin
-- Clubs and Champions lists loaded every Gatekeeper and every current
-- certificate, in batches of 1,000, just to count them. This counts them in
-- the database instead, for the clubs on the page, in one grouped query.
--
-- For each club asked about (only clubs with at least one active member are
-- returned):
--   gatekeepers  active Gatekeepers
--   people       active Champions and Gatekeepers
--   certified    of those people, how many hold at least one current
--                certificate (any type) that is valid or expiring soon —
--                the same rule as certifiedFigures() in lib/cert-summary.ts
--                and club_certified_people().
--
-- Read-only (STABLE, a plain SELECT) and SECURITY INVOKER: it runs with the
-- caller's own access rules on profiles and certificate_statuses, so it can
-- never count anyone the caller couldn't already read row by row. A Champion
-- gets only what they can see of their own club; other clubs return nothing.
--
-- Safe for the code that is live now: a new function, nothing else changes.
CREATE OR REPLACE FUNCTION public.club_list_figures(p_club_ids uuid[])
RETURNS TABLE (club_id uuid, gatekeepers bigint, people bigint, certified bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    p.club_id,
    count(*) FILTER (WHERE p.role = 'gatekeeper'),
    count(*),
    count(*) FILTER (WHERE EXISTS (
      SELECT 1 FROM public.certificate_statuses cs
      WHERE cs.holder_id = p.id
        AND cs.is_current
        AND cs.removed_at IS NULL
        AND cs.status IN ('valid', 'expiring_soon')
    ))
  FROM public.profiles p
  WHERE p.is_active
    AND p.role IN ('champion', 'gatekeeper')
    AND p.club_id = ANY (p_club_ids)
  GROUP BY p.club_id;
$$;

REVOKE ALL ON FUNCTION public.club_list_figures(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.club_list_figures(uuid[]) TO authenticated;
