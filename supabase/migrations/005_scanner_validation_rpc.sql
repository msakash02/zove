-- ============================================================================
-- Migration 005: Atomic QR Ticket Validation & Audit Logging RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.validate_ticket_scan(
  p_qr_token TEXT,
  p_event_code TEXT DEFAULT 'NY27',
  p_gate_id TEXT DEFAULT NULL,
  p_device_info TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_staff RECORD;
  v_event RECORD;
  v_ticket RECORD;
  v_updated RECORD;
  v_used_info RECORD;
  v_clean_token TEXT;
  v_token_hash TEXT;
  v_gate_id TEXT;
  v_device TEXT;
  v_now TIMESTAMPTZ := now();
BEGIN
  -- 1. Verify caller is an active admin or scanner staff account
  SELECT id, email, full_name, role, gate_id, is_active
  INTO v_staff
  FROM public.staff
  WHERE id = auth.uid()
  LIMIT 1;

  IF v_staff.id IS NULL OR v_staff.is_active IS NOT TRUE OR v_staff.role NOT IN ('admin', 'scanner') THEN
    RAISE EXCEPTION 'Unauthorized: Active scanner or admin account required.';
  END IF;

  v_gate_id := COALESCE(NULLIF(BTRIM(p_gate_id), ''), NULLIF(BTRIM(v_staff.gate_id), ''), 'GATE-A');
  v_device := LEFT(COALESCE(NULLIF(BTRIM(p_device_info), ''), 'Mobile Browser'), 200);
  v_clean_token := BTRIM(COALESCE(p_qr_token, ''));

  -- 2. Verify active event exists
  SELECT id, code, name, is_active
  INTO v_event
  FROM public.events
  WHERE code = COALESCE(NULLIF(BTRIM(p_event_code), ''), 'NY27')
  LIMIT 1;

  IF v_event.id IS NULL OR v_event.is_active IS NOT TRUE THEN
    INSERT INTO public.scan_logs (
      event_id,
      scan_status,
      scanner_id,
      scanner_email,
      gate_id,
      device_info,
      message,
      scanned_at
    )
    VALUES (
      v_event.id,
      'INACTIVE_EVENT',
      v_staff.id,
      v_staff.email,
      v_gate_id,
      v_device,
      'Event is inactive or not found.',
      v_now
    );

    RETURN jsonb_build_object(
      'status', 'INACTIVE_EVENT',
      'ticket_number', NULL,
      'category', NULL,
      'gate_id', v_gate_id,
      'scanned_at', v_now,
      'message', 'Event is inactive or unavailable.'
    );
  END IF;

  -- 3. Validate non-empty QR token and compute SHA-256 hash
  IF v_clean_token = '' THEN
    INSERT INTO public.scan_logs (
      event_id,
      scan_status,
      scanner_id,
      scanner_email,
      gate_id,
      device_info,
      message,
      scanned_at
    )
    VALUES (
      v_event.id,
      'INVALID',
      v_staff.id,
      v_staff.email,
      v_gate_id,
      v_device,
      'Empty QR token submitted.',
      v_now
    );

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'ticket_number', NULL,
      'category', NULL,
      'gate_id', v_gate_id,
      'scanned_at', v_now,
      'message', 'Unreadable or empty QR code.'
    );
  END IF;

  v_token_hash := encode(extensions.digest(convert_to(v_clean_token, 'UTF8'), 'sha256'), 'hex');

  -- 4. Look up ticket by hashed token
  SELECT id, event_id, ticket_number, category, status, used_at, used_gate, cancelled_at
  INTO v_ticket
  FROM public.tickets
  WHERE qr_token_hash = v_token_hash
  LIMIT 1;

  IF v_ticket.id IS NULL THEN
    INSERT INTO public.scan_logs (
      event_id,
      qr_token_hash,
      scan_status,
      scanner_id,
      scanner_email,
      gate_id,
      device_info,
      message,
      scanned_at
    )
    VALUES (
      v_event.id,
      v_token_hash,
      'INVALID',
      v_staff.id,
      v_staff.email,
      v_gate_id,
      v_device,
      'Unknown QR token: ticket does not exist.',
      v_now
    );

    RETURN jsonb_build_object(
      'status', 'INVALID',
      'ticket_number', NULL,
      'category', NULL,
      'gate_id', v_gate_id,
      'scanned_at', v_now,
      'message', 'Invalid or unrecognized ticket QR.'
    );
  END IF;

  -- 5. Confirm ticket belongs to the active event
  IF v_ticket.event_id <> v_event.id THEN
    INSERT INTO public.scan_logs (
      event_id,
      ticket_id,
      ticket_number,
      qr_token_hash,
      scan_status,
      scanner_id,
      scanner_email,
      gate_id,
      device_info,
      message,
      scanned_at
    )
    VALUES (
      v_event.id,
      v_ticket.id,
      v_ticket.ticket_number,
      v_token_hash,
      'WRONG_EVENT',
      v_staff.id,
      v_staff.email,
      v_gate_id,
      v_device,
      'Ticket belongs to a different event.',
      v_now
    );

    RETURN jsonb_build_object(
      'status', 'WRONG_EVENT',
      'ticket_number', v_ticket.ticket_number,
      'category', v_ticket.category,
      'gate_id', v_gate_id,
      'scanned_at', v_now,
      'message', 'Ticket belongs to a different event.'
    );
  END IF;

  -- 6. Reject cancelled tickets
  IF v_ticket.status = 'CANCELLED' THEN
    INSERT INTO public.scan_logs (
      event_id,
      ticket_id,
      ticket_number,
      qr_token_hash,
      scan_status,
      scanner_id,
      scanner_email,
      gate_id,
      device_info,
      message,
      scanned_at
    )
    VALUES (
      v_event.id,
      v_ticket.id,
      v_ticket.ticket_number,
      v_token_hash,
      'CANCELLED',
      v_staff.id,
      v_staff.email,
      v_gate_id,
      v_device,
      'Entry denied: ticket is cancelled.',
      v_now
    );

    RETURN jsonb_build_object(
      'status', 'CANCELLED',
      'ticket_number', v_ticket.ticket_number,
      'category', v_ticket.category,
      'cancelled_at', v_ticket.cancelled_at,
      'gate_id', v_gate_id,
      'scanned_at', v_now,
      'message', 'Cancelled ticket — entry denied.'
    );
  END IF;

  -- 7. Atomic conditional UPDATE: only ONE concurrent caller can flip UNUSED -> USED
  UPDATE public.tickets
  SET
    status = 'USED',
    used_at = v_now,
    used_by = v_staff.id,
    used_gate = v_gate_id
  WHERE id = v_ticket.id
    AND event_id = v_event.id
    AND status = 'UNUSED'
  RETURNING id, ticket_number, category, used_at, used_gate
  INTO v_updated;

  IF v_updated.id IS NOT NULL THEN
    INSERT INTO public.scan_logs (
      event_id,
      ticket_id,
      ticket_number,
      qr_token_hash,
      scan_status,
      scanner_id,
      scanner_email,
      gate_id,
      device_info,
      message,
      scanned_at
    )
    VALUES (
      v_event.id,
      v_updated.id,
      v_updated.ticket_number,
      v_token_hash,
      'APPROVED',
      v_staff.id,
      v_staff.email,
      v_gate_id,
      v_device,
      'Valid ticket approved at gate.',
      v_now
    );

    RETURN jsonb_build_object(
      'status', 'APPROVED',
      'ticket_number', v_updated.ticket_number,
      'category', v_updated.category,
      'used_at', v_updated.used_at,
      'gate_id', v_updated.used_gate,
      'scanned_at', v_now,
      'message', 'Entry Approved'
    );
  END IF;

  -- 8. Ticket was already USED (including concurrent race condition)
  SELECT used_at, used_gate
  INTO v_used_info
  FROM public.tickets
  WHERE id = v_ticket.id;

  INSERT INTO public.scan_logs (
    event_id,
    ticket_id,
    ticket_number,
    qr_token_hash,
    scan_status,
    scanner_id,
    scanner_email,
    gate_id,
    device_info,
    message,
    scanned_at
  )
  VALUES (
    v_event.id,
    v_ticket.id,
    v_ticket.ticket_number,
    v_token_hash,
    'ALREADY_USED',
    v_staff.id,
    v_staff.email,
    v_gate_id,
    v_device,
    'Duplicate entry attempt blocked: ticket already used.',
    v_now
  );

  RETURN jsonb_build_object(
    'status', 'ALREADY_USED',
    'ticket_number', v_ticket.ticket_number,
    'category', v_ticket.category,
    'used_at', v_used_info.used_at,
    'used_gate', v_used_info.used_gate,
    'gate_id', v_gate_id,
    'scanned_at', v_now,
    'message', 'Already Used — Duplicate Entry Blocked'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_ticket_scan(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_ticket_scan(TEXT, TEXT, TEXT, TEXT) TO authenticated;
