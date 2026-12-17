-- ============================================================================
-- Migration 006: Admin Ticket Cancellation RPC (UNUSED -> CANCELLED only)
-- Used tickets can NEVER be reset or cancelled.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_cancel_ticket(p_ticket_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ticket RECORD;
  v_updated RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only admins can cancel tickets.';
  END IF;

  IF p_ticket_id IS NULL THEN
    RAISE EXCEPTION 'Ticket ID is required.';
  END IF;

  SELECT id, ticket_number, status
  INTO v_ticket
  FROM public.tickets
  WHERE id = p_ticket_id
  LIMIT 1;

  IF v_ticket.id IS NULL THEN
    RAISE EXCEPTION 'Ticket not found.';
  END IF;

  IF v_ticket.status = 'USED' THEN
    RAISE EXCEPTION 'Used ticket % cannot be cancelled or reset.', v_ticket.ticket_number;
  END IF;

  IF v_ticket.status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Ticket % is already cancelled.', v_ticket.ticket_number;
  END IF;

  UPDATE public.tickets
  SET
    status = 'CANCELLED',
    cancelled_at = now(),
    cancelled_by = auth.uid()
  WHERE id = p_ticket_id
    AND status = 'UNUSED'
  RETURNING id, ticket_number, status, cancelled_at
  INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Unable to cancel ticket % because its status changed.', v_ticket.ticket_number;
  END IF;

  RETURN jsonb_build_object(
    'id', v_updated.id,
    'ticket_number', v_updated.ticket_number,
    'status', v_updated.status,
    'cancelled_at', v_updated.cancelled_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_cancel_ticket(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_cancel_ticket(UUID) TO authenticated;
