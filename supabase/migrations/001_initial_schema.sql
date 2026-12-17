-- ============================================================================
-- Migration 001: Core Schema for New Year Event Ticketing & QR Entry System
-- Tables: events, staff, tickets, scan_logs
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. EVENTS TABLE
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  event_date TIMESTAMPTZ NOT NULL,
  venue TEXT NOT NULL,
  description TEXT,
  max_tickets INTEGER NOT NULL DEFAULT 500 CHECK (max_tickets > 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. STAFF TABLE (linked 1:1 with auth.users; no public self-registration)
CREATE TABLE IF NOT EXISTS public.staff (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'scanner')),
  gate_id TEXT DEFAULT 'GATE-A',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. TICKETS TABLE
CREATE TABLE IF NOT EXISTS public.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  sequence_no INTEGER NOT NULL CHECK (sequence_no >= 1),
  ticket_number TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'General Admission'
    CHECK (category IN ('General Admission', 'VIP Gold Lounge', 'Couple & Table Pass')),
  qr_token TEXT NOT NULL UNIQUE,
  qr_token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'UNUSED'
    CHECK (status IN ('UNUSED', 'USED', 'CANCELLED')),
  created_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ,
  used_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  used_gate TEXT,
  cancelled_at TIMESTAMPTZ,
  cancelled_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  CONSTRAINT tickets_event_sequence_unique UNIQUE (event_id, sequence_no),
  CONSTRAINT tickets_event_number_unique UNIQUE (event_id, ticket_number)
);

-- 4. SCAN LOGS TABLE (audit trail for every approved and rejected scan)
CREATE TABLE IF NOT EXISTS public.scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE SET NULL,
  ticket_number TEXT,
  qr_token_hash TEXT,
  scan_status TEXT NOT NULL CHECK (
    scan_status IN (
      'APPROVED',
      'ALREADY_USED',
      'CANCELLED',
      'INVALID',
      'WRONG_EVENT',
      'INACTIVE_EVENT'
    )
  ),
  scanner_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE RESTRICT,
  scanner_email TEXT,
  gate_id TEXT NOT NULL,
  device_info TEXT,
  message TEXT,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_staff_role_active
  ON public.staff (role, is_active);

CREATE INDEX IF NOT EXISTS idx_tickets_event_status
  ON public.tickets (event_id, status);

CREATE INDEX IF NOT EXISTS idx_tickets_sequence
  ON public.tickets (event_id, sequence_no);

CREATE INDEX IF NOT EXISTS idx_tickets_qr_token_hash
  ON public.tickets (qr_token_hash);

CREATE INDEX IF NOT EXISTS idx_scan_logs_scanned_at
  ON public.scan_logs (scanned_at DESC);

CREATE INDEX IF NOT EXISTS idx_scan_logs_status
  ON public.scan_logs (scan_status);

CREATE INDEX IF NOT EXISTS idx_scan_logs_ticket_id
  ON public.scan_logs (ticket_id);

CREATE INDEX IF NOT EXISTS idx_scan_logs_scanner_id
  ON public.scan_logs (scanner_id);

-- PREVENT RESETTING A USED TICKET BACK TO UNUSED OR CANCELLED
CREATE OR REPLACE FUNCTION public.prevent_used_ticket_reset()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status = 'USED' AND NEW.status IS DISTINCT FROM 'USED' THEN
    RAISE EXCEPTION 'Used tickets cannot be reset or modified to another status.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_used_ticket_reset ON public.tickets;
CREATE TRIGGER trg_prevent_used_ticket_reset
  BEFORE UPDATE ON public.tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_used_ticket_reset();
