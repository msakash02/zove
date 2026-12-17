import { supabase } from '@/services/supabase';

export const SCAN_STATUS_FILTERS = [
  'ALL',
  'APPROVED',
  'ALREADY_USED',
  'CANCELLED',
  'INVALID',
  'WRONG_EVENT',
];

/**
 * Fetches paginated scan_logs with search & status/gate filtering for Admin Scan History.
 *
 * @param {{ page?: number, pageSize?: number, status?: string, gateId?: string, search?: string }} params
 */
export async function fetchScanLogsPage({
  page = 1,
  pageSize = 25,
  status = 'ALL',
  gateId = 'ALL',
  search = '',
} = {}) {
  if (!supabase) {
    return { logs: [], count: 0 };
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('scan_logs')
    .select(
      'id, ticket_number, scan_status, scanner_email, gate_id, device_info, message, scanned_at',
      { count: 'exact' }
    )
    .order('scanned_at', { ascending: false })
    .range(from, to);

  if (status && status !== 'ALL') {
    query = query.eq('scan_status', status);
  }

  if (gateId && gateId !== 'ALL') {
    query = query.eq('gate_id', gateId);
  }

  const trimmed = search.trim();
  if (trimmed) {
    query = query.or(
      `ticket_number.ilike.%${trimmed}%,scanner_email.ilike.%${trimmed}%,gate_id.ilike.%${trimmed}%`
    );
  }

  const { data, error, count } = await query;
  if (error) {
    throw new Error(error.message);
  }

  return { logs: data ?? [], count: count ?? 0 };
}

/**
 * Fetches matching scan_logs in chunks for CSV export.
 */
export async function fetchScanLogsForExport({
  status = 'ALL',
  gateId = 'ALL',
  search = '',
} = {}) {
  if (!supabase) return [];

  const chunkSize = 250;
  let offset = 0;
  const collected = [];

  while (true) {
    let query = supabase
      .from('scan_logs')
      .select(
        'ticket_number, scan_status, scanned_at, gate_id, scanner_email, device_info, message'
      )
      .order('scanned_at', { ascending: false })
      .range(offset, offset + chunkSize - 1);

    if (status && status !== 'ALL') {
      query = query.eq('scan_status', status);
    }

    if (gateId && gateId !== 'ALL') {
      query = query.eq('gate_id', gateId);
    }

    const trimmed = search.trim();
    if (trimmed) {
      query = query.or(
        `ticket_number.ilike.%${trimmed}%,scanner_email.ilike.%${trimmed}%,gate_id.ilike.%${trimmed}%`
      );
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    if (!data || data.length === 0) break;
    collected.push(...data);
    if (data.length < chunkSize) break;
    offset += chunkSize;
  }

  return collected;
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/**
 * Exports scan audit logs to CSV.
 */
export function downloadScanLogsCsv(rows, fileName = 'NY27-Scan-History.csv') {
  const headers = [
    'Ticket Number',
    'Scan Status',
    'Scanned At',
    'Gate',
    'Scanner Staff',
    'Device',
    'Details',
  ];

  const lines = [
    headers.join(','),
    ...rows.map((row) =>
      [
        row.ticket_number || 'UNKNOWN',
        row.scan_status,
        row.scanned_at,
        row.gate_id,
        row.scanner_email || '',
        row.device_info || '',
        row.message || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
