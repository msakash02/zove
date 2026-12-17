import { supabase } from '@/services/supabase';

export const TICKET_CATEGORIES = [
  'General Admission',
  'VIP Gold Lounge',
  'Couple & Table Pass',
];

/**
 * Fetches live aggregated ticket and scan statistics via admin-only RPC.
 *
 * @param {string} [eventCode='NY27']
 */
export async function getAdminDashboardStats(eventCode = 'NY27') {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await supabase.rpc('get_admin_dashboard_stats', {
    p_event_code: eventCode,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

/**
 * Atomically generates a batch of unique tickets (NY27-0001..NY27-0500) via RPC.
 *
 * @param {{ eventCode?: string, batchSize?: number, category?: string }} options
 */
export async function generateTicketBatch({
  eventCode = 'NY27',
  batchSize = 100,
  category = 'General Admission',
} = {}) {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await supabase.rpc('admin_generate_ticket_batch', {
    p_event_code: eventCode,
    p_batch_size: batchSize,
    p_category: category,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

/**
 * Fetches a paginated slice of tickets for mobile-safe rendering.
 *
 * @param {{ eventId: string, page?: number, pageSize?: number, status?: string, search?: string }} params
 */
export async function fetchTicketsPage({
  eventId,
  page = 1,
  pageSize = 20,
  status = 'ALL',
  search = '',
}) {
  if (!supabase || !eventId) {
    return { tickets: [], count: 0 };
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('tickets')
    .select(
      'id, sequence_no, ticket_number, category, qr_token, status, created_at, used_at, used_gate, cancelled_at',
      { count: 'exact' }
    )
    .eq('event_id', eventId)
    .order('sequence_no', { ascending: true })
    .range(from, to);

  if (status && status !== 'ALL') {
    query = query.eq('status', status);
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    query = query.ilike('ticket_number', `%${trimmedSearch}%`);
  }

  const { data, error, count } = await query;
  if (error) {
    throw new Error(error.message);
  }

  return { tickets: data ?? [], count: count ?? 0 };
}

/**
 * Fetches all matching tickets in pages of 250 for reliable QR/PDF export.
 *
 * @param {{ eventId: string, status?: string, startSeq?: number, endSeq?: number }} params
 */
export async function fetchTicketsForExport({
  eventId,
  status = 'ALL',
  startSeq = 1,
  endSeq = 500,
}) {
  if (!supabase || !eventId) {
    return [];
  }

  const chunkSize = 250;
  let offset = 0;
  const collected = [];

  while (true) {
    let query = supabase
      .from('tickets')
      .select('id, sequence_no, ticket_number, category, qr_token, status, created_at')
      .eq('event_id', eventId)
      .gte('sequence_no', startSeq)
      .lte('sequence_no', endSeq)
      .order('sequence_no', { ascending: true })
      .range(offset, offset + chunkSize - 1);

    if (status && status !== 'ALL') {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    if (!data || data.length === 0) {
      break;
    }

    collected.push(...data);
    if (data.length < chunkSize) {
      break;
    }
    offset += chunkSize;
  }

  return collected;
}

/**
 * Cancels an UNUSED ticket via admin-only RPC. USED tickets cannot be reset or cancelled.
 *
 * @param {string} ticketId
 */
export async function cancelUnusedTicket(ticketId) {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await supabase.rpc('admin_cancel_ticket', {
    p_ticket_id: ticketId,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

/**
 * Fetches tickets (without raw qr_token) for safe CSV report export.
 *
 * @param {{ eventId: string, status?: string, search?: string }} params
 */
export async function fetchTicketsForReport({ eventId, status = 'ALL', search = '' }) {
  if (!supabase || !eventId) return [];

  const chunkSize = 250;
  let offset = 0;
  const collected = [];

  while (true) {
    let query = supabase
      .from('tickets')
      .select('ticket_number, category, status, created_at, used_at, used_gate, cancelled_at')
      .eq('event_id', eventId)
      .order('sequence_no', { ascending: true })
      .range(offset, offset + chunkSize - 1);

    if (status && status !== 'ALL') {
      query = query.eq('status', status);
    }

    const trimmed = search.trim();
    if (trimmed) {
      query = query.ilike('ticket_number', `%${trimmed}%`);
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
 * Converts ticket report rows into a downloadable CSV file (excludes raw QR secrets).
 *
 * @param {Array<object>} rows
 * @param {string} [fileName]
 */
export function downloadTicketsCsvReport(rows, fileName = 'NY27-Ticket-Report.csv') {
  const headers = [
    'Ticket Number',
    'Category',
    'Status',
    'Generated At',
    'Used At',
    'Used Gate',
    'Cancelled At',
  ];

  const lines = [
    headers.join(','),
    ...rows.map((row) =>
      [
        row.ticket_number,
        row.category,
        row.status,
        row.created_at,
        row.used_at || '',
        row.used_gate || '',
        row.cancelled_at || '',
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
