-- profiles.avatar_url (HMM-461).
--
-- The live database already has this column (the Gatekeeper app saves profile
-- photos in it, and 20261112000002_security_f3_protected_profile_fields uses
-- it), but no migration ever created it, so a database built from these
-- migrations (local or CI) was missing it.
--
-- On live this does nothing: the column exists, so IF NOT EXISTS skips it.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
