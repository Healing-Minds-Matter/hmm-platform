-- Club district (portal redesign, Dec 2026): which of Sri Lanka's 25
-- districts a club is in, or the Maldives, so the Super Admin dashboard can
-- place clubs on its map.
--
-- Only adds one nullable column. No existing column, RLS policy, function or
-- query changes: the clubs RLS policies cover every column already (Super
-- Admins write, members read their own club), and existing clubs keep
-- district NULL until a Super Admin chooses one.
--
-- The allowed names match lib/districts.ts (CLUB_DISTRICTS);
-- lib/districts.test.ts fails if the two lists drift apart.

ALTER TABLE public.clubs
  ADD COLUMN IF NOT EXISTS district TEXT;

ALTER TABLE public.clubs
  DROP CONSTRAINT IF EXISTS clubs_district_check;

ALTER TABLE public.clubs
  ADD CONSTRAINT clubs_district_check CHECK (
    district IS NULL OR district IN (
      'Colombo', 'Gampaha', 'Kalutara',
      'Kandy', 'Matale', 'Nuwara Eliya',
      'Galle', 'Matara', 'Hambantota',
      'Jaffna', 'Kilinochchi', 'Mannar', 'Vavuniya', 'Mullaitivu',
      'Batticaloa', 'Ampara', 'Trincomalee',
      'Kurunegala', 'Puttalam',
      'Anuradhapura', 'Polonnaruwa',
      'Badulla', 'Monaragala',
      'Ratnapura', 'Kegalle',
      'Maldives'
    )
  );

COMMENT ON COLUMN public.clubs.district IS
  'One of the 25 Sri Lanka districts or Maldives (lib/districts.ts). NULL = not chosen yet.';
