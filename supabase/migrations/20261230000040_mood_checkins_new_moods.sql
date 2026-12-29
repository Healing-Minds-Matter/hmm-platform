-- HMM-591: the redesigned Gatekeeper app offers five new moods: Happy, Calm,
-- Sad, Anxious and Angry.
--
-- The first five (great, good, okay, low, heavy) stay allowed: saved check-ins
-- keep the mood the person chose, and older versions of the app still send
-- them. No saved check-in is changed.
ALTER TABLE public.mood_checkins DROP CONSTRAINT mood_checkins_mood_check;
ALTER TABLE public.mood_checkins ADD CONSTRAINT mood_checkins_mood_check
  CHECK (mood IN ('happy','calm','sad','anxious','angry',
                  'great','good','okay','low','heavy'));
