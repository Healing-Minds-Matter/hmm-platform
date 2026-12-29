-- HMM-639: the same certificate (same person, certification type and date
-- achieved) could be saved twice: by two saves at the same moment, or by a
-- direct API call. The form already refuses it; now the database does too.
--
-- Removed certificates (removed_at set) don't count, so a certificate removed
-- by mistake can be added again with the same date. Restoring a removed one
-- while an identical one is on record is refused (the app says it already
-- exists). Additive and safe for the code that is live now: a refused save
-- there shows "That certificate already exists."
--
-- Before applying, list any existing duplicates (expected: no rows):
--
--   SELECT holder_id, type_id, achieved_on, count(*) AS copies,
--          array_agg(id ORDER BY created_at) AS certificate_ids
--   FROM public.certificates
--   WHERE removed_at IS NULL
--   GROUP BY holder_id, type_id, achieved_on
--   HAVING count(*) > 1
--   ORDER BY holder_id, type_id, achieved_on;
--
-- If any are listed, the index below is not created (a notice says so).
-- Remove the extra copies through the app (Remove → "Duplicate record"),
-- then run this migration's DO block again.

DO $$
DECLARE
  v_duplicates int;
BEGIN
  SELECT count(*) INTO v_duplicates FROM (
    SELECT 1 FROM public.certificates
    WHERE removed_at IS NULL
    GROUP BY holder_id, type_id, achieved_on
    HAVING count(*) > 1
  ) d;

  IF v_duplicates > 0 THEN
    RAISE NOTICE 'HMM-639: % duplicate certificate group(s) found; unique index not created. Remove the duplicates and run this again.', v_duplicates;
  ELSE
    -- The app recognises this name in the error (lib/certificates.ts, DUPLICATE_CERTIFICATE_INDEX).
    CREATE UNIQUE INDEX IF NOT EXISTS certificates_one_per_holder_type_date
      ON public.certificates (holder_id, type_id, achieved_on)
      WHERE removed_at IS NULL;
  END IF;
END $$;
