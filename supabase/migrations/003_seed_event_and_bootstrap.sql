-- ============================================================================
-- Migration 003: Default NY27 Event Seed & Safe Admin Bootstrap Instructions
-- ============================================================================

-- Seed the official New Year 2027 event (idempotent)
INSERT INTO public.events (code, name, event_date, venue, description, max_tickets, is_active)
VALUES (
  'NY27',
  'Midnight Gold NYE 2027',
  '2026-12-31T20:00:00+05:30',
  'Grand Horizon Pavilion, Skyline Waterfront Boulevard',
  'Exclusive New Year Countdown & Celebration with single-use QR entry verification.',
  500,
  true
)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- SAFE ADMIN BOOTSTRAP (RUN MANUALLY IN SUPABASE SQL EDITOR)
-- Never expose public admin registration in the frontend.
--
-- Step 1: In Supabase Dashboard -> Authentication -> Users -> "Add user",
--         create your Admin account with email + strong password
--         (check "Auto Confirm User").
--
-- Step 2: Replace 'admin@yourdomain.com' and 'Event Admin' below and run:
--
-- INSERT INTO public.staff (id, email, full_name, role, gate_id, is_active)
-- SELECT id, email, 'Event Admin', 'admin', 'ADMIN-DESK', true
-- FROM auth.users
-- WHERE email = 'admin@yourdomain.com'
-- ON CONFLICT (id) DO UPDATE
-- SET role = 'admin', is_active = true;
--
-- Step 3: To add Gate Scanner staff later, create their user in
--         Authentication -> Users, then run:
--
-- INSERT INTO public.staff (id, email, full_name, role, gate_id, is_active)
-- SELECT id, email, 'Gate A Scanner', 'scanner', 'GATE-A', true
-- FROM auth.users
-- WHERE email = 'scanner1@yourdomain.com'
-- ON CONFLICT (id) DO UPDATE
-- SET role = 'scanner', gate_id = 'GATE-A', is_active = true;
-- ============================================================================
