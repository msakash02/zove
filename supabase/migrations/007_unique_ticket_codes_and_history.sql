-- ============================================================================
-- Migration 007: Non-Predictable Unique Ticket Codes & Duplicate Scan Summary
-- ============================================================================

-- Helper to generate an unambiguous 8-character random code (excludes 0/O/1/I)
CREATE OR REPLACE FUNCTION public.generate_unique_ticket_code(p_prefix TEXT DEFAULT 'NY27')
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_alphabet CONSTANT TEXT := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes BYTEA;
  v_part1 TEXT := '';
  v_part2 TEXT := '';
  v_idx INTEGER;
  v_candidate TEXT;
BEGIN
  LOOP
    v_bytes := extensions.gen_random_bytes(8);
    v_part1 := '';
    v_part2 := '';

    FOR i IN 0..3 LOOP
      v_idx := (get_byte(v_bytes, i) % length(v_alphabet)) + 1;
      v_part1 := v_part1 || substr(v_alphabet, v_idx, 1);
    END LOOP;

    FOR i IN 4..7 LOOP
      v_idx := (get_byte(v_bytes, i) % length(v_alphabet)) + 1;
      v_part2 := v_part2 || substr(v_alphabet, v_idx, 1);
    END LOOP;

    v_candidate := p_prefix || '-' || v_part1 || '-' || v_part2;

    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.tickets WHERE ticket_number = v_candidate
    );
  END LOOP;

  RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_unique_ticket_code(TEXT) FROM PUBLIC, anon, authenticated;

-- Replace batch ticket generator to assign non-predictable NY27-XXXX-XXXX codes
CREATE OR REPLACE FUNCTION public.admin_generate_ticket_batch(
  p_event_code TEXT DEFAULT 'NY27',
  p_batch_size INTEGER DEFAULT 100,
  p_category TEXT DEFAULT 'General Admission'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_event RECORD;
  v_current_max INTEGER;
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

  IF p_category NOT IN ('General Admission', 'VIP Gold Lounge', 'Couple & Table Pass') THEN
    RAISE EXCEPTION 'Invalid ticket category: %', p_category;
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

  IF v_current_max >= v_event.max_tickets THEN
    RETURN jsonb_build_object(
      'generated_count', 0,
      'total_generated', v_current_max,
      'max_tickets', v_event.max_tickets,
      'remaining_capacity', 0,
      'first_ticket', NULL,
      'last_ticket', NULL,
      'completed', true
    );
  END IF;

  v_start_seq := v_current_max + 1;
  v_end_seq := LEAST(v_current_max + p_batch_size, v_event.max_tickets);

  FOR v_seq IN v_start_seq..v_end_seq LOOP
    v_ticket_no := public.generate_unique_ticket_code(v_event.code);

    -- 24 bytes (192 bits) CSPRNG opaque token, completely independent of ticket_number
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
    'total_generated', v_end_seq,
    'max_tickets', v_event.max_tickets,
    'remaining_capacity', GREATEST(v_event.max_tickets - v_end_seq, 0),
    'first_ticket', v_first_ticket,
    'last_ticket', v_last_ticket,
    'completed', (v_end_seq >= v_event.max_tickets)
  );
END;
$$;

-- RPC returning tickets that had duplicate scan attempts (same QR scanned 2+ times)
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
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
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

REVOKE ALL ON FUNCTION public.get_duplicate_scan_summary(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_duplicate_scan_summary(TEXT) TO authenticated;
