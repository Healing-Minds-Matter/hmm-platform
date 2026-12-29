-- A certificate number can't be set or changed by an update, also while it is
-- still empty. Numbers come only from next_certificate_number(), which this
-- trigger calls itself when a digital design is chosen.
-- Same function as 20261103000000, with one condition removed.

CREATE OR REPLACE FUNCTION public.certificates_before()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_type public.certification_types;
  v_system boolean := public.cert_is_system();
  v_legacy boolean := public.cert_legacy();
  v_reason text := nullif(btrim(coalesce(current_setting('hmm.edit_reason', true), '')), '');
  v_removing boolean; v_restoring boolean; v_edit boolean; v_digital boolean;
BEGIN
  SELECT * INTO v_type FROM public.certification_types WHERE id = NEW.type_id;

  IF TG_OP = 'INSERT' THEN
    IF NOT v_legacy AND NOT (v_system AND NEW.migrated) THEN
      IF public.cert_type_retired(NEW.type_id) THEN
        RAISE EXCEPTION '% is retired and can’t be awarded.', v_type.name USING ERRCODE = '23514';
      END IF;
      PERFORM public.cert_check_date(v_type, NEW.achieved_on);
    END IF;
    NEW.validity_value := v_type.validity_value;
    NEW.validity_unit  := v_type.validity_unit;
    NEW.expires_on     := public.cert_expiry(NEW.achieved_on, NEW.validity_value, NEW.validity_unit);
    IF NOT v_system THEN
      NEW.added_by := auth.uid(); NEW.migrated := false; NEW.certificate_number := NULL; NEW.pdf_path := NULL; NEW.reissued_at := NULL;
    END IF;
    NEW.removed_at := NULL; NEW.removed_by := NULL; NEW.removed_reason_category := NULL; NEW.removed_reason := NULL;
    NEW.created_at := now(); NEW.updated_at := now();
    IF NEW.design_version IS NOT NULL THEN
      IF NOT (v_system OR public.cert_can('certifications.digital.generate')) THEN
        RAISE EXCEPTION 'You don’t have permission to generate digital certificates.' USING ERRCODE = '42501';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.certification_designs WHERE type_id = NEW.type_id AND version = NEW.design_version) THEN
        RAISE EXCEPTION 'That certificate design version doesn’t exist.' USING ERRCODE = '23514';
      END IF;
      NEW.certificate_number := public.next_certificate_number(NEW.type_id, extract(year FROM NEW.achieved_on)::int);
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.holder_id <> OLD.holder_id OR NEW.type_id <> OLD.type_id OR NEW.migrated <> OLD.migrated
     OR NEW.added_by IS DISTINCT FROM OLD.added_by OR NEW.created_at <> OLD.created_at
     OR NEW.validity_value IS DISTINCT FROM OLD.validity_value OR NEW.validity_unit IS DISTINCT FROM OLD.validity_unit THEN
    RAISE EXCEPTION 'The person, certification type and validity of a certificate can’t be changed.' USING ERRCODE = '23514';
  END IF;
  -- The number is only ever set below, from the sequence, when a design is chosen.
  IF NEW.certificate_number IS DISTINCT FROM OLD.certificate_number THEN
    RAISE EXCEPTION 'A certificate number never changes.' USING ERRCODE = '23514';
  END IF;

  v_removing  := OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL;
  v_restoring := OLD.removed_at IS NOT NULL AND NEW.removed_at IS NULL;
  v_digital   := NEW.design_version IS DISTINCT FROM OLD.design_version OR NEW.pdf_path IS DISTINCT FROM OLD.pdf_path OR NEW.reissued_at IS DISTINCT FROM OLD.reissued_at;
  v_edit      := NEW.achieved_on <> OLD.achieved_on OR NEW.format <> OLD.format
                 OR NEW.attachment_path IS DISTINCT FROM OLD.attachment_path OR v_digital;

  IF v_removing THEN
    IF v_edit THEN RAISE EXCEPTION 'Remove a certificate on its own, without other changes.'; END IF;
    IF NOT (v_legacy OR public.cert_can('certifications.official.remove')) THEN
      RAISE EXCEPTION 'You don’t have permission to remove certificates.' USING ERRCODE = '42501';
    END IF;
    NEW.removed_at := now();
    NEW.removed_by := CASE WHEN v_system THEN NEW.removed_by ELSE auth.uid() END;
  ELSIF v_restoring THEN
    IF v_edit THEN RAISE EXCEPTION 'Undo a removal on its own, without other changes.'; END IF;
    IF NOT (v_system OR public.current_user_role() = 'super_admin') THEN
      RAISE EXCEPTION 'Only a Super Admin can undo a removal.' USING ERRCODE = '42501';
    END IF;
    NEW.removed_by := NULL; NEW.removed_reason_category := NULL; NEW.removed_reason := NULL;
  ELSIF OLD.removed_at IS NOT NULL THEN
    IF v_edit OR NEW.removed_reason IS DISTINCT FROM OLD.removed_reason OR NEW.removed_reason_category IS DISTINCT FROM OLD.removed_reason_category THEN
      RAISE EXCEPTION 'A removed certificate can’t be changed.' USING ERRCODE = '23514';
    END IF;
  ELSIF v_edit THEN
    IF NOT v_legacy THEN
      IF NOT public.cert_can('certifications.official.edit') THEN
        RAISE EXCEPTION 'You don’t have permission to edit certificates.' USING ERRCODE = '42501';
      END IF;
      IF v_digital AND NOT public.cert_can('certifications.digital.generate') THEN
        RAISE EXCEPTION 'You don’t have permission to generate digital certificates.' USING ERRCODE = '42501';
      END IF;
      IF v_reason IS NULL AND NOT v_system THEN
        RAISE EXCEPTION 'Give a reason for the change.' USING ERRCODE = '23514';
      END IF;
      IF NEW.achieved_on <> OLD.achieved_on THEN PERFORM public.cert_check_date(v_type, NEW.achieved_on); END IF;
    END IF;
    IF NEW.achieved_on <> OLD.achieved_on THEN
      NEW.expires_on := public.cert_expiry(NEW.achieved_on, NEW.validity_value, NEW.validity_unit);
    END IF;
    IF NEW.design_version IS NOT NULL AND NEW.design_version IS DISTINCT FROM OLD.design_version THEN
      IF NOT EXISTS (SELECT 1 FROM public.certification_designs WHERE type_id = NEW.type_id AND version = NEW.design_version) THEN
        RAISE EXCEPTION 'That certificate design version doesn’t exist.' USING ERRCODE = '23514';
      END IF;
      IF NEW.certificate_number IS NULL THEN
        NEW.certificate_number := public.next_certificate_number(NEW.type_id, extract(year FROM NEW.achieved_on)::int);
      END IF;
    END IF;
  ELSIF v_reason IS NOT NULL THEN
    RAISE EXCEPTION 'Nothing has changed.' USING ERRCODE = '23514';
  ELSE
    -- No meaningful change; keep the removal fields as they were.
    NEW.removed_reason := OLD.removed_reason; NEW.removed_reason_category := OLD.removed_reason_category;
  END IF;
  NEW.expires_on := CASE WHEN NEW.achieved_on <> OLD.achieved_on THEN NEW.expires_on ELSE OLD.expires_on END;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
