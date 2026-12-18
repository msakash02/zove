-- ============================================================================
-- Migration 009: Two Ticket Tiers (250 GA Entry ₹999 + 250 GA + Food ₹1,299)
-- ============================================================================

-- Update category constraint while preserving compatibility with any existing rows
ALTER TABLE public.tickets
  DROP CONSTRAINT IF EXISTS tickets_category_check;

ALTER TABLE public.tickets
  ADD CONSTRAINT tickets_category_check CHECK (
    category IN (
      'GA Entry (₹999)',
      'GA + Unlimited Food (₹1,299)',
      'General Admission',
      'VIP Gold Lounge',
      'Couple & Table Pass'
    )
  );

-- Update dashboard stats RPC to return per-tier counts out of 250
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
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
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

-- Enforce 250-ticket cap per tier inside atomic batch generator
CREATE OR REPLACE FUNCTION public.admin_generate_ticket_batch(
  p_event_code TEXT DEFAULT 'NY27',
  p_batch_size INTEGER DEFAULT 50,
  p_category TEXT DEFAULT 'GA + Unlimited Food (₹1,299)'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_event RECORD;
  v_current_max INTEGER;
  v_cat_count INTEGER;
  v_tier_cap CONSTANT INTEGER := 250;
  v_allowed_count INTEGER;
  v_start_seq INTEGER;
  v_end_seq INTEGER;
  v_seq INTEGER;
  v_ticket_no TEXT;
  v_raw_token TEXT;
  v_token_hash TEXT;
  v_inserted_count INTEGER := 0;
  v_first_ticket TEXT := NULL;
  v_last_ticket TEXT := NULL;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only admins can generate tickets.';
  END IF;

  IF p_batch_size IS NULL OR p_batch_size < 1 OR p_batch_size > 250 THEN
    RAISE EXCEPTION 'Batch size must be between 1 and 250.';
  END IF;

  IF p_category NOT IN ('GA Entry (₹999)', 'GA + Unlimited Food (₹1,299)') THEN
    RAISE EXCEPTION 'Invalid ticket category: %. Choose GA Entry (₹999) or GA + Unlimited Food (₹1,299).', p_category;
  END IF;

  SELECT id, code, max_tickets, is_active
  INTO v_event
  FROM public.events
  WHERE code = p_event_code
  LIMIT 1;

  IF v_event.id IS NULL THEN
    RAISE EXCEPTION 'Event % not found.', p_event_code;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_event.id::TEXT));

  SELECT COALESCE(MAX(sequence_no), 0)
  INTO v_current_max
  FROM public.tickets
  WHERE event_id = v_event.id;

  SELECT COUNT(*)::INTEGER
  INTO v_cat_count
  FROM public.tickets
  WHERE event_id = v_event.id
    AND category = p_category;

  v_allowed_count := LEAST(
    p_batch_size,
    GREATEST(v_tier_cap - v_cat_count, 0),
    GREATEST(v_event.max_tickets - v_current_max, 0)
  );

  IF v_allowed_count <= 0 THEN
    RETURN jsonb_build_object(
      'generated_count', 0,
      'category', p_category,
      'category_total', v_cat_count,
      'category_remaining', GREATEST(v_tier_cap - v_cat_count, 0),
      'total_generated', v_current_max,
      'max_tickets', v_event.max_tickets,
      'remaining_capacity', GREATEST(v_event.max_tickets - v_current_max, 0),
      'first_ticket', NULL,
      'last_ticket', NULL,
      'completed', (v_current_max >= v_event.max_tickets)
    );
  END IF;

  v_start_seq := v_current_max + 1;
  v_end_seq := v_current_max + v_allowed_count;

  FOR v_seq IN v_start_seq..v_end_seq LOOP
    v_ticket_no := public.generate_unique_ticket_code(v_event.code);

    v_raw_token := 'zova_' || rtrim(
      replace(replace(encode(extensions.gen_random_bytes(24), 'base64'), '+', '-'), '/', '_'),
      '='
    );

    v_token_hash := encode(extensions.digest(convert_to(v_raw_token, 'UTF8'), 'sha256'), 'hex');

    INSERT INTO public.tickets (
      event_id,
      sequence_no,
      ticket_number,
      category,
      qr_token,
      qr_token_hash,
      status,
      created_by
    )
    VALUES (
      v_event.id,
      v_seq,
      v_ticket_no,
      p_category,
      v_raw_token,
      v_token_hash,
      'UNUSED',
      auth.uid()
    );

    IF v_first_ticket IS NULL THEN
      v_first_ticket := v_ticket_no;
    END IF;
    v_last_ticket := v_ticket_no;
    v_inserted_count := v_inserted_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'generated_count', v_inserted_count,
    'category', p_category,
    'category_total', v_cat_count + v_inserted_count,
    'category_remaining', GREATEST(v_tier_cap - (v_cat_count + v_inserted_count), 0),
    'total_generated', v_end_seq,
    'max_tickets', v_event.max_tickets,
    'remaining_capacity', GREATEST(v_event.max_tickets - v_end_seq, 0),
    'first_ticket', v_first_ticket,
    'last_ticket', v_last_ticket,
    'completed', (v_end_seq >= v_event.max_tickets)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_stats(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_generate_ticket_batch(TEXT, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_generate_ticket_batch(TEXT, INTEGER, TEXT) TO authenticated;
