-- Story 9.4 Scenario 05 (HMM-473): every delegation event is logged with the
-- delegator, delegate, role delegated, period, event type and timestamp.
--
-- The "created" and "ended manually" entries are written by this trigger
-- (migration 20261113000005). They already had the delegator, delegate and
-- period; this adds the role delegated (the delegator's role at that moment)
-- and the event type, the same keys the daily "activated" / "expired" entries
-- use (lib/delegations-events.ts).
--
-- Safe for the code currently live: it only adds keys to the entry's details.
-- Action names, trigger and grants are unchanged. Safe to run more than once.

CREATE OR REPLACE FUNCTION public.audit_role_delegation_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_details jsonb := jsonb_build_object('delegator_id', NEW.delegator_id, 'delegate_id', NEW.delegate_id,
                                        'starts_at', NEW.starts_at, 'ends_at', NEW.ends_at,
                                        'role_delegated', (SELECT role FROM public.profiles WHERE id = NEW.delegator_id));
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.audit_permission_write('role_delegation.created', 'role_delegation', NEW.id,
      v_details || jsonb_build_object('event', 'created'));
  ELSIF OLD.ended_early_at IS NULL AND NEW.ended_early_at IS NOT NULL AND NEW.ended_reason = 'manual' THEN
    PERFORM public.audit_permission_write('role_delegation.ended_manually', 'role_delegation', NEW.id,
      v_details || jsonb_build_object('event', 'ended_manually', 'occurred_at', NEW.ended_early_at));
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.audit_role_delegation_change() FROM PUBLIC, anon, authenticated;
