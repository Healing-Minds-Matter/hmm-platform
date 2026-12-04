-- Local / CI databases only: `supabase start` and `supabase db reset` run this
-- after the migrations. It is never applied to the live project.
--
-- On a fresh database the QPR certification type starts "today" (the
-- migration takes the earliest existing QPR date, and there are none), so
-- any certificate dated earlier is refused. Live QPR has been offered for
-- years; give the local copy an early start date to match.
UPDATE public.certification_types SET offered_from = DATE '2020-01-01' WHERE code = 'QPR';
