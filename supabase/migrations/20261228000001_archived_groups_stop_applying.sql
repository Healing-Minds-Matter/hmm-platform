-- HMM-553: an archived permission group kept applying. Archiving sets
-- permission_groups.is_active = false, but the three functions that resolve
-- permissions read group_permissions and group_members without looking at
-- the group, so its members stayed allowed or blocked and the access screen
-- still named it as the source.
--
-- Now only active groups count, in:
--   * cert_effective_unchecked() - used by cert_can(), the check behind every
--     permission-gated action and database rule;
--   * effective_permission()     - the "why" shown on the access screen;
--   * list_effective_permissions() - the list on the access screen.
-- Each function is otherwise copied unchanged from its latest version
-- (20261103000000, 20261112000001, 20261112000004).
--
-- Safe for the code currently live: archived groups simply stop counting,
-- which is what archiving already promised.

CREATE OR REPLACE FUNCTION public.cert_effective_unchecked(p_user uuid, p_permission text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ok boolean;
BEGIN
  SELECT is_enabled INTO v_ok FROM public.role_overrides WHERE user_id = p_user AND permission = p_permission;
  IF FOUND THEN RETURN v_ok; END IF;
  IF EXISTS (SELECT 1 FROM public.group_permissions gp JOIN public.group_members gm ON gm.group_id = gp.group_id
             JOIN public.permission_groups pg ON pg.id = gp.group_id
             WHERE pg.is_active AND gm.user_id = p_user AND gp.permission = p_permission AND NOT gp.is_enabled) THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.group_permissions gp JOIN public.group_members gm ON gm.group_id = gp.group_id
             JOIN public.permission_groups pg ON pg.id = gp.group_id
             WHERE pg.is_active AND gm.user_id = p_user AND gp.permission = p_permission AND gp.is_enabled) THEN RETURN true; END IF;
  SELECT p.is_enabled INTO v_ok FROM public.permissions p JOIN public.profiles u ON u.role = p.role
  WHERE u.id = p_user AND p.permission = p_permission;
  RETURN coalesce(v_ok, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.effective_permission(p_user_id UUID, p_permission TEXT)
RETURNS TABLE (is_enabled BOOLEAN, source public.permission_source, source_detail JSONB)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_individual public.role_overrides;
  v_role       public.user_role;
  v_role_row   public.permissions;
  v_deny_groups JSONB;
  v_allow_groups JSONB;
BEGIN
  IF NOT public.is_active_user()
     OR (p_user_id IS DISTINCT FROM auth.uid() AND public.current_user_role() IS DISTINCT FROM 'super_admin') THEN
    RAISE EXCEPTION 'not authorized to resolve permissions for this user' USING ERRCODE = '42501';
  END IF;

  -- 1. Individual exception - highest precedence.
  SELECT * INTO v_individual FROM public.role_overrides
    WHERE user_id = p_user_id AND permission = p_permission;
  IF FOUND THEN
    RETURN QUERY SELECT v_individual.is_enabled, 'individual'::public.permission_source,
      jsonb_build_object('role_override_id', v_individual.id);
    RETURN;
  END IF;

  -- 2. Group settings - deny-overrides if multiple groups disagree.
  SELECT jsonb_agg(jsonb_build_object('id', pg.id, 'name', pg.name))
    INTO v_deny_groups
    FROM public.group_permissions gp
    JOIN public.group_members gm ON gm.group_id = gp.group_id
    JOIN public.permission_groups pg ON pg.id = gp.group_id
    WHERE pg.is_active AND gm.user_id = p_user_id AND gp.permission = p_permission AND gp.is_enabled = FALSE;

  IF v_deny_groups IS NOT NULL THEN
    RETURN QUERY SELECT FALSE, 'group'::public.permission_source,
      jsonb_build_object('denying_groups', v_deny_groups);
    RETURN;
  END IF;

  SELECT jsonb_agg(jsonb_build_object('id', pg.id, 'name', pg.name))
    INTO v_allow_groups
    FROM public.group_permissions gp
    JOIN public.group_members gm ON gm.group_id = gp.group_id
    JOIN public.permission_groups pg ON pg.id = gp.group_id
    WHERE pg.is_active AND gm.user_id = p_user_id AND gp.permission = p_permission AND gp.is_enabled = TRUE;

  IF v_allow_groups IS NOT NULL THEN
    RETURN QUERY SELECT TRUE, 'group'::public.permission_source,
      jsonb_build_object('allowing_groups', v_allow_groups);
    RETURN;
  END IF;

  -- 3. Role default - fallback.
  SELECT role INTO v_role FROM public.profiles WHERE id = p_user_id;
  SELECT * INTO v_role_row FROM public.permissions
    WHERE role = v_role AND permission = p_permission;

  IF FOUND THEN
    RETURN QUERY SELECT v_role_row.is_enabled, 'role'::public.permission_source,
      jsonb_build_object('permission_id', v_role_row.id);
  ELSE
    RETURN QUERY SELECT FALSE, 'role'::public.permission_source,
      jsonb_build_object('note', 'no role default configured');
  END IF;
END;
$$;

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
  SELECT k.permission, ep.is_enabled, ep.source, ep.source_detail
  FROM (
    SELECT DISTINCT p.permission FROM public.permissions p
      JOIN public.profiles pr ON pr.role = p.role WHERE pr.id = p_user_id
    UNION
    SELECT DISTINCT ro.permission FROM public.role_overrides ro WHERE ro.user_id = p_user_id
    UNION
    SELECT DISTINCT gp.permission FROM public.group_permissions gp
      JOIN public.group_members gm ON gm.group_id = gp.group_id
      JOIN public.permission_groups pg ON pg.id = gp.group_id
      WHERE gm.user_id = p_user_id AND pg.is_active
  ) k
  CROSS JOIN LATERAL public.effective_permission(p_user_id, k.permission) ep;
END;
$$;
