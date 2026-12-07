-- Owner decision of 06/12/2026: the visual support (streak, last month, first steps, goal
-- milestones) starts on for people who never saved preferences. Saved choices are kept.
create or replace function private.m4_default_preferences() returns jsonb
language sql immutable set search_path='' as $$
 select '{"theme":"system","discreet":false,"motion":"system","density":"comfortable","motivation":true,"shortcuts":["central","movement","panorama","planning","calendar","recurrence","payable"],"hidden_areas":[]}'::jsonb;
$$;
