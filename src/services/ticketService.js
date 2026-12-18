import { supabase } from '@/services/supabase';

export const TICKET_TIERS = [
  {
    value: 'GA + Unlimited Food (₹1,299)',
    shortLabel: 'GA + Food',
    price: '₹1,299',
    maxCount: 250,
    template: '/ticket1299.PNG',
    perks: [
      'General Admission (GA) Entry',
      'Unlimited Food Included',
      'One Person Entry',
    ],
  },
  {
    value: 'GA Entry (₹999)',
    shortLabel: 'GA Entry',
    price: '₹999',
    maxCount: 250,
    template: '/ticket999.PNG',
    perks: [
      'General Admission (GA) Entry',
      'Food not included',
      'One Person Entry',
    ],
  },
];

export const TICKET_CATEGORIES = TICKET_TIERS.map((tier) => tier.value);

/**
 * Fetches live aggregated ticket and scan statistics via admin-only RPC.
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
 * Atomically generates a batch of unique passes (capped at 250 per tier, 500 total).
 */
export async function generateTicketBatch({
  eventCode = 'NY27',
  batchSize = 50,
  category = TICKET_CATEGORIES[0],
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
 */
export async function fetchTicketsPage({
  eventId,
  page = 1,
  pageSize = 25,
  status = 'ALL',
  category = 'ALL',
  search = '',
  isAdmin = true,
}) {
  if (!supabase || !eventId) {
    return { tickets: [], count: 0 };
  }

  if (!isAdmin) {
    const { data, error } = await supabase.rpc('get_staff_tickets_page', {
      p_event_id: eventId,
      p_page: page,
      p_page_size: pageSize,
      p_status: status,
      p_category: category,
      p_search: search.trim(),
    });

    if (error) {
      throw new Error(error.message);
    }

    return {
      tickets: data?.tickets ?? [],
      count: data?.count ?? 0,
    };
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('tickets')
    .select(
      'id, sequence_no, ticket_number, category, qr_token, status, created_at, used_at, used_gate, cancelled_at, used_by_staff:staff!tickets_used_by_fkey(email, full_name)',
      { count: 'exact' }
    )
    .eq('event_id', eventId)
    .order('sequence_no', { ascending: true })
    .range(from, to);

  if (status && status !== 'ALL') {
    query = query.eq('status', status);
  }

  if (category && category !== 'ALL') {
    query = query.eq('category', category);
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    query = query.ilike('ticket_number', `%${trimmedSearch}%`);
  }

  const { data, error, count } = await query;
  if (error) {
    throw new Error(error.message);
  }

  const normalized = (data ?? []).map((row) => ({
    ...row,
    used_by_email: row.used_by_staff?.email ?? null,
    used_by_name: row.used_by_staff?.full_name ?? null,
  }));

  return { tickets: normalized, count: count ?? 0 };
}

/**
 * Fetches matching tickets in pages of 250 and applies slice range relative
 * to the filtered category so per-tier exports work regardless of generation order.
 */
export async function fetchTicketsForExport({
  eventId,
  status = 'ALL',
  category = 'ALL',
  startIndex = 1,
  endIndex = 500,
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
      .order('sequence_no', { ascending: true })
      .range(offset, offset + chunkSize - 1);

    if (status && status !== 'ALL') {
      query = query.eq('status', status);
    }

    if (category && category !== 'ALL') {
      query = query.eq('category', category);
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

  const sliceStart = Math.max(startIndex - 1, 0);
  const sliceEnd = Math.max(endIndex, sliceStart);
  return collected.slice(sliceStart, sliceEnd);
}

/**
 * Cancels an UNUSED ticket via admin-only RPC. USED tickets cannot be reset or cancelled.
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
 */
export async function fetchTicketsForReport({ eventId, status = 'ALL', search = '' }) {
  if (!supabase || !eventId) return [];

  const chunkSize = 250;
  let offset = 0;
  const collected = [];

  while (true) {
    let query = supabase
      .from('tickets')
      .select(
        'ticket_number, category, status, created_at, used_at, used_gate, cancelled_at, used_by_staff:staff!tickets_used_by_fkey(email)'
      )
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
 */
export function downloadTicketsCsvReport(rows, fileName = 'NY27-Ticket-Report.csv') {
  const headers = [
    'Ticket Number',
    'Category',
    'Status',
    'Generated At',
    'Used At',
    'Scanned By',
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
        row.used_by_staff?.email || row.used_by_email || '',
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
