-- ============================================================================
-- Migration 010: Read-Only Stats, Tickets (no QR secrets) & History for Scanners
-- ============================================================================

-- 1. Allow active staff (admin + scanner) to read live aggregate dashboard stats
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats(p_event_code TEXT DEFAULT 'NY27')
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event RECORD;
  v_ticket_stats RECORD;
  v_scan_stats RECORD;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Unauthorized: Active staff access required.';
  END IF;

  SELECT id, code, name, event_date, venue, max_tickets, is_active
  INTO v_event
  FROM public.events
  WHERE code = p_event_code
  LIMIT 1;

  IF v_event.id IS NULL THEN
    RAISE EXCEPTION 'Event % not found.', p_event_code;
  END IF;

  SELECT
    COUNT(*)::INTEGER AS total_generated,
    COUNT(*) FILTER (WHERE status = 'USED')::INTEGER AS total_used,
    COUNT(*) FILTER (WHERE status = 'UNUSED')::INTEGER AS total_unused,
    COUNT(*) FILTER (WHERE status = 'CANCELLED')::INTEGER AS total_cancelled,
    COALESCE(MAX(sequence_no), 0)::INTEGER AS max_sequence,
    COUNT(*) FILTER (WHERE category = 'GA + Unlimited Food (₹1,299)')::INTEGER AS count_ga_food,
    COUNT(*) FILTER (WHERE category = 'GA Entry (₹999)')::INTEGER AS count_ga_entry,
    COUNT(*) FILTER (WHERE category = 'GA + Unlimited Food (₹1,299)' AND status = 'USED')::INTEGER AS used_ga_food,
    COUNT(*) FILTER (WHERE category = 'GA Entry (₹999)' AND status = 'USED')::INTEGER AS used_ga_entry
  INTO v_ticket_stats
  FROM public.tickets
  WHERE event_id = v_event.id;

  SELECT
    COUNT(*) FILTER (WHERE scan_status = 'APPROVED')::INTEGER AS total_successful_entries,
    COUNT(*) FILTER (WHERE scan_status = 'ALREADY_USED')::INTEGER AS total_duplicate_attempts,
    COUNT(*) FILTER (WHERE scan_status <> 'APPROVED')::INTEGER AS total_rejected_scans,
    COUNT(*)::INTEGER AS total_scan_events
  INTO v_scan_stats
  FROM public.scan_logs
  WHERE event_id = v_event.id;

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_event.id,
      'code', v_event.code,
      'name', v_event.name,
      'event_date', v_event.event_date,
      'venue', v_event.venue,
      'max_tickets', v_event.max_tickets,
      'is_active', v_event.is_active
    ),
    'total_generated', v_ticket_stats.total_generated,
    'total_used', v_ticket_stats.total_used,
    'total_unused', v_ticket_stats.total_unused,
    'total_cancelled', v_ticket_stats.total_cancelled,
    'total_successful_entries', v_scan_stats.total_successful_entries,
    'total_duplicate_attempts', v_scan_stats.total_duplicate_attempts,
    'total_rejected_scans', v_scan_stats.total_rejected_scans,
    'total_scan_events', v_scan_stats.total_scan_events,
    'max_sequence', v_ticket_stats.max_sequence,
    'remaining_capacity', GREATEST(v_event.max_tickets - v_ticket_stats.max_sequence, 0),
    'categories', jsonb_build_object(
      'GA + Unlimited Food (₹1,299)', v_ticket_stats.count_ga_food,
      'GA Entry (₹999)', v_ticket_stats.count_ga_entry
    ),
    'categories_used', jsonb_build_object(
      'GA + Unlimited Food (₹1,299)', v_ticket_stats.used_ga_food,
      'GA Entry (₹999)', v_ticket_stats.used_ga_entry
    )
  );
END;
$$;

-- 2. Allow active staff to view Repeated QRs summary
CREATE OR REPLACE FUNCTION public.get_duplicate_scan_summary(p_event_code TEXT DEFAULT 'NY27')
RETURNS TABLE (
  ticket_number TEXT,
  total_scans BIGINT,
  approved_scans BIGINT,
  duplicate_attempts BIGINT,
  first_scanned_at TIMESTAMPTZ,
  last_scanned_at TIMESTAMPTZ,
  gates TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Unauthorized: Active staff access required.';
  END IF;

  RETURN QUERY
  SELECT
    sl.ticket_number,
    COUNT(*)::BIGINT AS total_scans,
    COUNT(*) FILTER (WHERE sl.scan_status = 'APPROVED')::BIGINT AS approved_scans,
    COUNT(*) FILTER (WHERE sl.scan_status = 'ALREADY_USED')::BIGINT AS duplicate_attempts,
    MIN(sl.scanned_at) AS first_scanned_at,
    MAX(sl.scanned_at) AS last_scanned_at,
    ARRAY_AGG(DISTINCT sl.gate_id ORDER BY sl.gate_id) AS gates
  FROM public.scan_logs sl
  JOIN public.events e ON e.id = sl.event_id
  WHERE e.code = p_event_code
    AND sl.ticket_number IS NOT NULL
  GROUP BY sl.ticket_number
  HAVING COUNT(*) FILTER (WHERE sl.scan_status = 'ALREADY_USED') > 0
  ORDER BY MAX(sl.scanned_at) DESC;
END;
$$;

-- 3. Allow active staff to read scan_logs (read-only)
DROP POLICY IF EXISTS "Admins can read all scan logs" ON public.scan_logs;
DROP POLICY IF EXISTS "Active staff can read scan logs" ON public.scan_logs;
CREATE POLICY "Active staff can read scan logs"
  ON public.scan_logs
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- 4. Safe paginated ticket reader for staff (NEVER exposes qr_token or qr_token_hash)
CREATE OR REPLACE FUNCTION public.get_staff_tickets_page(
  p_event_id UUID,
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 25,
  p_status TEXT DEFAULT 'ALL',
  p_category TEXT DEFAULT 'ALL',
  p_search TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_offset INTEGER;
  v_limit INTEGER;
  v_search TEXT;
  v_total_count INTEGER;
  v_rows JSONB;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Unauthorized: Active staff access required.';
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_page_size, 25), 1), 100);
  v_offset := GREATEST(COALESCE(p_page, 1) - 1, 0) * v_limit;
  v_search := BTRIM(COALESCE(p_search, ''));

  SELECT COUNT(*)::INTEGER
  INTO v_total_count
  FROM public.tickets t
  WHERE t.event_id = p_event_id
    AND (p_status = 'ALL' OR t.status = p_status)
    AND (p_category = 'ALL' OR t.category = p_category)
    AND (v_search = '' OR t.ticket_number ILIKE '%' || v_search || '%');

  SELECT COALESCE(jsonb_agg(sub), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      t.id,
      t.sequence_no,
      t.ticket_number,
      t.category,
      t.status,
      t.created_at,
      t.used_at,
      t.used_gate,
      s.email AS used_by_email,
      s.full_name AS used_by_name,
      t.cancelled_at
    FROM public.tickets t
    LEFT JOIN public.staff s ON s.id = t.used_by
    WHERE t.event_id = p_event_id
      AND (p_status = 'ALL' OR t.status = p_status)
      AND (p_category = 'ALL' OR t.category = p_category)
      AND (v_search = '' OR t.ticket_number ILIKE '%' || v_search || '%')
    ORDER BY t.sequence_no ASC
    LIMIT v_limit
    OFFSET v_offset
  ) AS sub;

  RETURN jsonb_build_object(
    'tickets', v_rows,
    'count', v_total_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_staff_tickets_page(UUID, INTEGER, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_staff_tickets_page(UUID, INTEGER, INTEGER, TEXT, TEXT, TEXT) TO authenticated;
