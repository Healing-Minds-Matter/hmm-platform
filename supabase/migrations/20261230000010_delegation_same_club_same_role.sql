-- HMM-624 (Tech Lead review W7): a delegation lets the delegate borrow the
-- delegator's access for a while (Story 9.4). Until now any two people could
-- be paired, so a delegate from another club could be set up for a club they
-- can't act in.
--
-- Agreed rule, now checked whenever a delegation is created or its people are
-- changed:
--   * a Super Admin (no club) can only be covered by another active Super
--     Admin;
--   * anyone else only by an active person with the same role in the same
--     club.
-- The Create delegation form and createDelegationAction apply the same rule
-- (lib/delegation-rule.ts). A refused pair raises check_violation (23514),
-- which the action shows on the covering-person field.
--
-- Existing rows are not changed or re-checked: this is a trigger on INSERT
-- and on UPDATE OF delegator_id / delegate_id only, not a CHECK constraint.
-- Ending a delegation (ended_early_at, ended_reason) never fires it. Moving a
-- person to another club ends their delegations in the app
-- (endDelegationsForMovedUser); deactivation already did (HMM-165).
--
-- Safe for the code currently live: it only checks new delegations. Safe to
-- run more than once.

CREATE OR REPLACE FUNCTION public.enforce_delegation_same_club_same_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_delegator public.profiles%ROWTYPE;
  v_delegate  public.profiles%ROWTYPE;
BEGIN
  -- An update that doesn't change who is involved is left alone.
  IF TG_OP = 'UPDATE'
     AND NEW.delegator_id IS NOT DISTINCT FROM OLD.delegator_id
     AND NEW.delegate_id IS NOT DISTINCT FROM OLD.delegate_id THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_delegator FROM public.profiles WHERE id = NEW.delegator_id;
  SELECT * INTO v_delegate  FROM public.profiles WHERE id = NEW.delegate_id;

  IF v_delegator.id IS NULL OR v_delegate.id IS NULL THEN
    RAISE EXCEPTION 'Delegation people not found.' USING ERRCODE = '23514';
  END IF;

  IF v_delegator.role = 'super_admin' THEN
    IF v_delegate.role IS DISTINCT FROM 'super_admin' OR v_delegate.is_active IS NOT TRUE THEN
      RAISE EXCEPTION 'A Super Admin can only be covered by another active Super Admin.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF v_delegate.role IS DISTINCT FROM v_delegator.role
     OR v_delegate.is_active IS NOT TRUE
     OR v_delegator.club_id IS NULL
     OR v_delegate.club_id IS DISTINCT FROM v_delegator.club_id THEN
    RAISE EXCEPTION 'The covering person must be an active person with the same role in the same club.' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_delegation_same_club_same_role() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_role_delegations_same_club_same_role ON public.role_delegations;
CREATE TRIGGER trg_role_delegations_same_club_same_role
  BEFORE INSERT OR UPDATE OF delegator_id, delegate_id ON public.role_delegations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_delegation_same_club_same_role();

-- To run by hand: active delegations (not ended, end date not reached) that
-- break the rule above. Nothing here changes them.
--
-- SELECT rd.id, rd.starts_at, rd.ends_at,
--        dr.full_name AS delegator, dr.role AS delegator_role, dr.club_id AS delegator_club,
--        de.full_name AS delegate,  de.role AS delegate_role,  de.club_id AS delegate_club,
--        de.is_active AS delegate_active
-- FROM public.role_delegations rd
-- JOIN public.profiles dr ON dr.id = rd.delegator_id
-- JOIN public.profiles de ON de.id = rd.delegate_id
-- WHERE rd.ended_early_at IS NULL
--   AND rd.ends_at > now()
--   AND (
--     de.is_active IS NOT TRUE
--     OR de.role IS DISTINCT FROM dr.role
--     OR (dr.role <> 'super_admin' AND (dr.club_id IS NULL OR de.club_id IS DISTINCT FROM dr.club_id))
--   )
-- ORDER BY rd.starts_at;
