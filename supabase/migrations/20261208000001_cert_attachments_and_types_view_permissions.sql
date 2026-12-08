-- Story 10.15 Scenario 01 "Enforced everywhere" (HMM-477, found during HMM-470).
-- Two certification permissions were not enforced by the database.
--
-- 1. certifications.attachments.manage ("Manage certificate attachments")
--    Before: never checked. Anyone allowed to add or edit an official
--    certificate could also set or replace its attachment.
--    Now: a new trigger refuses a new official certificate WITH an attachment,
--    or a change to an official certificate's attachment, unless the caller has
--    this permission. Club scope is still checked by the RLS policies.
--    Not affected: certificates without a file, other edits, the old QPR form's
--    copies (cert_legacy) and server/system writes (cert_is_system), and
--    self-reported certifications (the holder's own uploads from the app),
--    which follow certifications.self.manage as before.
--    A separate trigger, so certificates_before() (20261103000000) is not
--    copied. Order against trg_certificates_before doesn't matter: that
--    trigger never changes attachment_path, and a refusal stops the write.
--
-- 2. certifications.types.view ("View certification types")
--    Before: the read policy on certification_types was auth.uid() IS NOT NULL.
--    A plain cert_can('certifications.types.view') would break readers who
--    don't have it: Gatekeepers (default off) see the names of the
--    certifications they hold in the app, and Champions need the type list to
--    add certificates and to show certificate lists. Agreed rule (8 Dec 2026):
--    a type can be read by someone who
--      a) has View certification types, or
--      b) has Add official certificates (to pick a type), or
--      c) can see a certificate of that type (RLS on certificates applies:
--         their own, or their club's Gatekeepers' with journey view).
--    Super Admins pass a) (cert_can is true for them).
--    certification_type_statuses is security_invoker, so it follows this.
--    SECURITY DEFINER triggers and functions read types as before.
--
-- Safe for the code currently live: default role settings give every
-- Champion and Super Admin all three permissions above, and Gatekeepers keep
-- seeing the types they hold.

-- ── 1. Attachments ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.certificates_attachments_permission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.cert_is_system() OR public.cert_legacy() THEN RETURN NEW; END IF;
  IF (TG_OP = 'INSERT' AND NEW.attachment_path IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.attachment_path IS DISTINCT FROM OLD.attachment_path) THEN
    IF NOT public.cert_can('certifications.attachments.manage') THEN
      RAISE EXCEPTION 'You don’t have permission to add or replace certificate attachments.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.certificates_attachments_permission() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.certificates_attachments_permission() TO service_role;

DROP TRIGGER IF EXISTS trg_certificates_attachments ON public.certificates;
CREATE TRIGGER trg_certificates_attachments BEFORE INSERT OR UPDATE OF attachment_path ON public.certificates
  FOR EACH ROW EXECUTE FUNCTION public.certificates_attachments_permission();

-- ── 2. Certification types ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "certification_types: read" ON public.certification_types;
CREATE POLICY "certification_types: read" ON public.certification_types FOR SELECT TO authenticated
  USING (
    (SELECT public.cert_can('certifications.types.view'))
    OR (SELECT public.cert_can('certifications.award'))
    OR EXISTS (SELECT 1 FROM public.certificates c WHERE c.type_id = certification_types.id)
  );
