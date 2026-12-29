-- HMM-560: "Check a person's access" (and the full breakdown, and the
-- Champion permissions panel) left out access received through a delegation.
-- list_effective_permissions() called effective_permission(), which knows
-- only exceptions, groups and the role default. The real check, cert_can(),
-- also allows a permission the person borrows from someone who has delegated
-- to them (Story 9.4 Scenario 03: the union of both), so the screen said "not
-- allowed" while the action worked.
--
-- Now, when the person's own setting is "off", an active delegation from
-- someone who has the permission turns it "on" with source 'delegated' and
-- source_detail {"borrowed_from": <delegator id>}, exactly as cert_can()
-- decides it:
--   * the delegator's permission is resolved with cert_effective_unchecked()
--     (the same function cert_can() uses, active groups only, HMM-553);
--   * only delegations in v_active_role_delegations count (inside their dates,
--     not ended early, delegator still active);
--   * a permission restricted to Super Admins is never borrowed.
-- The delegator's role defaults are added to the list of permissions, so a
-- borrowed permission the person's own role doesn't list still shows.
--
-- Same columns and the same access check as before (yourself, or a Super
-- Admin), so it is safe for the code currently live: the screens already show
-- the 'delegated' source ("Borrowed through a delegation").

CREATE OR REPLACE FUNCTION public.list_effective_permissions(p_user_id UUID)
RETURNS TABLE (permission TEXT, is_enabled BOOLEAN, source public.permission_source, source_detail JSONB)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_active_user()
     OR (p_user_id IS DISTINCT FROM auth.uid() AND public.current_user_role() IS DISTINCT FROM 'super_admin') THEN
    RAISE EXCEPTION 'not authorized to resolve permissions for this user' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH keys AS (
    SELECT DISTINCT p.permission FROM public.permissions p
      JOIN public.profiles pr ON pr.role = p.role WHERE pr.id = p_user_id
    UNION
    SELECT DISTINCT ro.permission FROM public.role_overrides ro WHERE ro.user_id = p_user_id
    UNION
    SELECT DISTINCT gp.permission FROM public.group_permissions gp
      JOIN public.group_members gm ON gm.group_id = gp.group_id
      JOIN public.permission_groups pg ON pg.id = gp.group_id
      WHERE gm.user_id = p_user_id AND pg.is_active
    UNION
    -- HMM-560: what a delegator's role lists, for permissions borrowed from them.
    SELECT DISTINCT p.permission FROM public.v_active_role_delegations rd
      JOIN public.profiles dp ON dp.id = rd.delegator_id
      JOIN public.permissions p ON p.role = dp.role
      WHERE rd.delegate_id = p_user_id
  ),
  own AS (
    SELECT k.permission, ep.is_enabled, ep.source, ep.source_detail
    FROM keys k
    CROSS JOIN LATERAL public.effective_permission(p_user_id, k.permission) ep
  )
  SELECT o.permission,
         (o.is_enabled OR d.delegator_id IS NOT NULL),
         CASE WHEN NOT o.is_enabled AND d.delegator_id IS NOT NULL THEN 'delegated'::public.permission_source ELSE o.source END,
         CASE WHEN NOT o.is_enabled AND d.delegator_id IS NOT NULL THEN jsonb_build_object('borrowed_from', d.delegator_id) ELSE o.source_detail END
  FROM own o
  LEFT JOIN LATERAL (
    SELECT rd.delegator_id
    FROM public.v_active_role_delegations rd
    WHERE NOT o.is_enabled
      AND rd.delegate_id = p_user_id
      AND NOT EXISTS (SELECT 1 FROM public.permission_catalog pc WHERE pc.key = o.permission AND pc.restricted_to = 'super_admin')
      AND public.cert_effective_unchecked(rd.delegator_id, o.permission)
    ORDER BY rd.delegator_id
    LIMIT 1
  ) d ON TRUE;
END;
$$;
