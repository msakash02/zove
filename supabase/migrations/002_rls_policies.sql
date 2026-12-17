-- ============================================================================
-- Migration 002: Privileges, Row Level Security (RLS) & Role-Based Helpers
-- ============================================================================

-- Ensure explicit least-privilege table grants (RLS enforces row & role access)
GRANT USAGE ON SCHEMA public TO authenticated;

REVOKE ALL ON public.events FROM PUBLIC, anon;
REVOKE ALL ON public.staff FROM PUBLIC, anon;
REVOKE ALL ON public.tickets FROM PUBLIC, anon;
REVOKE ALL ON public.scan_logs FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE ON public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.staff TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.tickets TO authenticated;
GRANT SELECT ON public.scan_logs TO authenticated;

-- Enable RLS on every exposed table
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs ENABLE ROW LEVEL SECURITY;

-- Role check helpers (SECURITY DEFINER with fixed search_path to avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff
    WHERE id = auth.uid()
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_staff() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ----------------------------------------------------------------------------
-- EVENTS POLICIES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Staff can read active events" ON public.events;
CREATE POLICY "Staff can read active events"
  ON public.events
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff() AND (is_active = true OR public.is_admin()));

DROP POLICY IF EXISTS "Admins can insert events" ON public.events;
CREATE POLICY "Admins can insert events"
  ON public.events
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update events" ON public.events;
CREATE POLICY "Admins can update events"
  ON public.events
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- STAFF POLICIES (no public signup; users only view own row, admins view/manage all)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Staff can read own profile" ON public.staff;
CREATE POLICY "Staff can read own profile"
  ON public.staff
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert staff" ON public.staff;
CREATE POLICY "Admins can insert staff"
  ON public.staff
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update staff" ON public.staff;
CREATE POLICY "Admins can update staff"
  ON public.staff
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- TICKETS POLICIES
-- Scanners CANNOT directly read or update tickets (must use atomic RPC).
-- Admins can read tickets and cancel UNUSED tickets; USED tickets cannot be reset.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can read tickets" ON public.tickets;
CREATE POLICY "Admins can read tickets"
  ON public.tickets
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert tickets" ON public.tickets;
CREATE POLICY "Admins can insert tickets"
  ON public.tickets
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can cancel unused tickets" ON public.tickets;
CREATE POLICY "Admins can cancel unused tickets"
  ON public.tickets
  FOR UPDATE
  TO authenticated
  USING (public.is_admin() AND status = 'UNUSED')
  WITH CHECK (public.is_admin() AND status = 'CANCELLED');

-- ----------------------------------------------------------------------------
-- SCAN LOGS POLICIES
-- Direct inserts/updates/deletes are blocked for all clients.
-- Only SECURITY DEFINER scanner validation RPC writes scan_logs.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can read all scan logs" ON public.scan_logs;
CREATE POLICY "Admins can read all scan logs"
  ON public.scan_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin() OR (public.is_active_staff() AND scanner_id = auth.uid()));
