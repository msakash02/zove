import { supabase } from '@/services/supabase';

/**
 * Builds a concise device descriptor for scan_logs without exposing sensitive info.
 */
export function getScannerDeviceLabel() {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Mobile Browser';
  if (/Android/i.test(ua)) return 'Android Mobile Browser';
  if (/Windows/i.test(ua)) return 'Windows Browser';
  if (/Mac/i.test(ua)) return 'macOS Browser';
  return 'Web Browser';
}

/**
 * Calls the atomic PostgreSQL RPC to validate a scanned QR token and mark UNUSED -> USED.
 *
 * @param {{ qrToken: string, eventCode?: string, gateId?: string }} params
 */
export async function validateTicketScan({
  qrToken,
  eventCode = 'NY27',
  gateId = 'GATE-A',
}) {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await supabase.rpc('validate_ticket_scan', {
    p_qr_token: qrToken,
    p_event_code: eventCode,
    p_gate_id: gateId,
    p_device_info: getScannerDeviceLabel(),
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

/**
 * Fetches recent scan attempts made by the currently signed-in scanner/staff member.
 *
 * @param {string} staffId
 * @param {number} [limit=6]
 */
export async function fetchMyRecentScans(staffId, limit = 6) {
  if (!supabase || !staffId) return [];

  const { data, error } = await supabase
    .from('scan_logs')
    .select('id, ticket_number, scan_status, gate_id, scanned_at, message')
    .eq('scanner_id', staffId)
    .order('scanned_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}
