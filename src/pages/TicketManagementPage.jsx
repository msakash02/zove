import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  QrCode,
  RefreshCw,
  Search,
} from 'lucide-react';
import { TicketQrModal } from '@/components/TicketQrModal';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import {
  cancelUnusedTicket,
  downloadTicketsCsvReport,
  fetchTicketsForReport,
  fetchTicketsPage,
  TICKET_TIERS,
} from '@/services/ticketService';

const PAGE_SIZE = 25;

const STATUS_STYLE = {
  USED: { label: 'Approved', cls: 'bg-[#16A34A]/15 text-[#15803D]' },
  UNUSED: { label: 'Pending', cls: 'bg-[#F6DC74] text-[#111315]' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-[#DC2626]/15 text-[#B91C1C]' },
};

/**
 * Sage Green Bento Tickets Registry with pill filters & inner-scrollable rows.
 */
export function TicketManagementPage() {
  const { isAdmin } = useAuth();
  const { stats, refresh: refreshStats } = useDashboardStats('NY27');
  const eventId = stats?.event?.id;

  const [tickets, setTickets] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [confirmCancelTicket, setConfirmCancelTicket] = useState(null);
  const [selectedQrTicket, setSelectedQrTicket] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const reloadList = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    try {
      const res = await fetchTicketsPage({
        eventId,
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter,
        category: categoryFilter,
        search: searchQuery,
        isAdmin,
      });
      setTickets(res.tickets);
      setTotalCount(res.count);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tickets.');
    } finally {
      setLoading(false);
    }
  }, [eventId, page, statusFilter, categoryFilter, searchQuery, isAdmin]);

  useEffect(() => {
    if (!eventId) return undefined;
    let active = true;

    fetchTicketsPage({
      eventId,
      page,
      pageSize: PAGE_SIZE,
      status: statusFilter,
      category: categoryFilter,
      search: searchQuery,
      isAdmin,
    })
      .then((res) => {
        if (!active) return;
        setTickets(res.tickets);
        setTotalCount(res.count);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load tickets.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId, page, statusFilter, categoryFilter, searchQuery, isAdmin]);

  const handleConfirmCancel = async () => {
    if (!confirmCancelTicket) return;
    setCancellingId(confirmCancelTicket.id);
    setError('');

    try {
      await cancelUnusedTicket(confirmCancelTicket.id);
      setConfirmCancelTicket(null);
      await Promise.all([reloadList(), refreshStats()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel ticket.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleExportCsv = async () => {
    if (!eventId || exporting) return;
    setExporting(true);
    setError('');
    try {
      const rows = await fetchTicketsForReport({
        eventId,
        status: statusFilter,
        search: searchQuery,
      });
      if (rows.length === 0) {
        throw new Error('No tickets match the current filter.');
      }
      downloadTicketsCsvReport(rows, `NY27-Tickets-${statusFilter.toLowerCase()}.csv`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const tabs = [
    { key: 'ALL', label: `All (${stats?.total_generated ?? 0})` },
    { key: 'USED', label: `Approved (${stats?.total_used ?? 0})` },
    { key: 'UNUSED', label: `Pending (${stats?.total_unused ?? 0})` },
    { key: 'CANCELLED', label: `Cancelled (${stats?.total_cancelled ?? 0})` },
  ];

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-3.5 pt-1">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111315]">Tickets</h1>
          <p className="text-xs font-medium text-[#5E5D58]">Approved in &amp; pending passes</p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin ? (
            <button
              type="button"
              disabled={exporting || !eventId}
              onClick={handleExportCsv}
              aria-label="Export CSV"
              title="Export CSV"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#111315] text-white disabled:opacity-45"
            >
              <FileSpreadsheet className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={reloadList}
            disabled={loading}
            aria-label="Refresh tickets"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DFD3] bg-white text-[#111315]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Horizontal Filter Pills */}
      <div className="inner-scroll flex gap-2 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setStatusFilter(tab.key);
              setPage(1);
            }}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition-colors ${
              statusFilter === tab.key
                ? 'bg-[#111315] text-white'
                : 'border border-[#E2DFD3] bg-white text-[#5E5D58]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Pass Type Filter */}
      <div className="grid grid-cols-3 gap-2">
        <div className="relative col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#5E5D58]" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search ticket code..."
            aria-label="Search ticket code"
            className="min-h-11 w-full rounded-full border border-[#E2DFD3] bg-white py-2 pr-4 pl-10 text-sm text-[#111315] placeholder:text-[#5E5D58]/70 focus:border-[#111315] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by ticket type"
          value={categoryFilter}
          onChange={(event) => {
            setCategoryFilter(event.target.value);
            setPage(1);
          }}
          className="min-h-11 rounded-full border border-[#E2DFD3] bg-white px-3 text-xs font-bold text-[#111315] focus:border-[#111315] focus:outline-none"
        >
          <option value="ALL">All Types</option>
          {TICKET_TIERS.map((tier) => (
            <option key={tier.value} value={tier.value}>
              {tier.price}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#F7BCB7] px-3.5 py-2.5 text-xs font-semibold text-[#111315]"
        >
          {error}
        </div>
      ) : null}

      {/* Sage Green Bento Inner-Scrollable Container (Reference Screen 1 Style) */}
      <div className="rounded-[28px] bg-[#C4CF94] p-3.5">
        <div className="inner-scroll h-[46vh] min-h-[260px] max-h-[500px] overflow-y-auto pr-1">
          {tickets.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-2xl bg-white/75 p-6 text-center text-xs font-medium text-[#111315]">
              {loading ? 'Loading tickets...' : 'No tickets match this filter.'}
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((ticket) => {
                const statusMeta = STATUS_STYLE[ticket.status] || STATUS_STYLE.UNUSED;
                return (
                  <div
                    key={ticket.id}
                    className="flex items-center justify-between gap-2.5 rounded-2xl bg-white px-3.5 py-3 shadow-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono text-xs font-bold text-[#111315] sm:text-sm">
                          {ticket.ticket_number}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <p className="mt-1 truncate text-[11px] font-medium text-[#5E5D58]">
                        {ticket.category} &middot;{' '}
                        {ticket.status === 'USED' && ticket.used_at
                          ? `In ${new Date(ticket.used_at).toLocaleTimeString()} • ${ticket.used_by_email || ticket.used_by_name || ticket.used_gate || 'Staff'}`
                          : ticket.status === 'CANCELLED' && ticket.cancelled_at
                            ? `Cancelled ${new Date(ticket.cancelled_at).toLocaleTimeString()}`
                            : `Issued ${new Date(ticket.created_at).toLocaleDateString()}`}
                      </p>
                    </div>

                    {isAdmin ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedQrTicket(ticket)}
                          aria-label={`View QR for ${ticket.ticket_number}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E2DFD3] bg-[#F7F5EE] text-[#111315] hover:bg-[#F6DC74]"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>

                        {ticket.status === 'UNUSED' ? (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelTicket(ticket)}
                            aria-label={`Cancel ${ticket.ticket_number}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#DC2626]/10 text-[#B91C1C] hover:bg-[#DC2626]/20"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[#111315]/10 pt-3 text-xs font-semibold text-[#111315]">
          <span>
            {page}/{totalPages} &middot; {totalCount} total
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-[#111315] disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-[#111315] disabled:opacity-45"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {confirmCancelTicket ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-[28px] border border-[#E2DFD3] bg-[#F7F5EE] p-5 shadow-2xl">
            <h2 className="text-base font-bold text-[#111315]">
              Cancel {confirmCancelTicket.ticket_number}?
            </h2>
            <p className="mt-2 text-xs text-[#5E5D58]">
              This pass will be permanently blocked at all gates.
            </p>
            <div className="mt-5 flex gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmCancelTicket(null)}
                disabled={Boolean(cancellingId)}
                className="flex-1"
              >
                Keep
              </Button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={Boolean(cancellingId)}
                className="min-h-11 flex-1 rounded-full bg-[#DC2626] px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancellingId ? 'Cancelling...' : 'Cancel Pass'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <TicketQrModal ticket={selectedQrTicket} onClose={() => setSelectedQrTicket(null)} />
    </div>
  );
}
