import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  QrCode,
  RefreshCw,
  Search,
} from 'lucide-react';
import { TicketQrModal } from '@/components/TicketQrModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import {
  cancelUnusedTicket,
  downloadTicketsCsvReport,
  fetchTicketsForReport,
  fetchTicketsPage,
} from '@/services/ticketService';

const PAGE_SIZE = 25;
const STATUS_TABS = ['ALL', 'UNUSED', 'USED', 'CANCELLED'];

const STATUS_BADGE_TONE = {
  UNUSED: 'gold',
  USED: 'approved',
  CANCELLED: 'duplicate',
};

/**
 * Admin Ticket Management Page: search, filter UNUSED/USED/CANCELLED, cancel UNUSED, export CSV.
 * Used tickets can never be reset.
 */
export function TicketManagementPage() {
  const { stats, refresh: refreshStats } = useDashboardStats('NY27');
  const eventId = stats?.event?.id;

  const [tickets, setTickets] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [confirmCancelTicket, setConfirmCancelTicket] = useState(null);
  const [selectedQrTicket, setSelectedQrTicket] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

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
        search: searchQuery,
      });
      setTickets(res.tickets);
      setTotalCount(res.count);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tickets.');
    } finally {
      setLoading(false);
    }
  }, [eventId, page, statusFilter, searchQuery]);

  useEffect(() => {
    if (!eventId) return undefined;
    let active = true;

    fetchTicketsPage({
      eventId,
      page,
      pageSize: PAGE_SIZE,
      status: statusFilter,
      search: searchQuery,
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
  }, [eventId, page, statusFilter, searchQuery]);

  const handleConfirmCancel = async () => {
    if (!confirmCancelTicket) return;
    setCancellingId(confirmCancelTicket.id);
    setError('');
    setFeedback('');

    try {
      const cancelled = await cancelUnusedTicket(confirmCancelTicket.id);
      setFeedback(`Ticket ${cancelled.ticket_number} has been cancelled.`);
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
        throw new Error('No tickets match the current filters to export.');
      }
      downloadTicketsCsvReport(
        rows,
        `NY27-Tickets-${statusFilter.toLowerCase()}.csv`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <section className="py-8 sm:py-12">
      <Container>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button to="/admin" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={exporting || !eventId}
            onClick={handleExportCsv}
          >
            <FileSpreadsheet className="h-4 w-4" />
            {exporting ? 'Exporting CSV...' : 'Export CSV Report'}
          </Button>
        </div>

        <Card>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <CardTitle className="text-xl sm:text-2xl">Ticket Management</CardTitle>
              <CardDescription>
                Search passes, inspect status, cancel unused tickets, or export reports. Used
                tickets are locked and cannot be reset.
              </CardDescription>
            </div>
            <Badge tone="neutral">{totalCount} matching ticket(s)</Badge>
          </div>

          {/* Search & Status Tabs */}
          <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A6A6A6]" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search ticket number (e.g. NY27-0042)"
                aria-label="Search ticket number"
                className="min-h-11 w-full rounded-xl border border-[#434240] bg-[#0C1015] py-2 pr-4 pl-10 text-sm text-white placeholder:text-[#A6A6A6]/60 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab);
                    setPage(1);
                  }}
                  className={`min-h-10 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                    statusFilter === tab
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E6C15A]'
                      : 'border-[#434240] bg-[#0C1015] text-[#A6A6A6] hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={reloadList}
                disabled={loading}
                aria-label="Refresh ticket list"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-500/40 bg-red-600/15 px-4 py-3 text-xs text-red-300"
            >
              {error}
            </div>
          ) : null}

          {feedback ? (
            <div className="mt-4 rounded-xl border border-green-500/40 bg-green-600/15 px-4 py-3 text-xs text-green-300">
              {feedback}
            </div>
          ) : null}

          {/* Tickets List */}
          {tickets.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#434240] bg-[#0C1015] p-8 text-center">
              <p className="text-sm font-medium text-white">
                {loading ? 'Loading tickets...' : 'No tickets found.'}
              </p>
              <p className="mt-1 text-xs text-[#A6A6A6]">
                Adjust your search or status filter, or generate tickets first.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              {tickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#434240] bg-[#0C1015] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-bold text-white">
                        {ticket.ticket_number}
                      </span>
                      <Badge tone={STATUS_BADGE_TONE[ticket.status] || 'neutral'}>
                        {ticket.status}
                      </Badge>
                      <span className="text-xs text-[#A6A6A6]">{ticket.category}</span>
                    </div>

                    <p className="mt-1.5 text-xs text-[#A6A6A6]">
                      {ticket.status === 'USED' && ticket.used_at
                        ? `Scanned at ${new Date(ticket.used_at).toLocaleString()} (${ticket.used_gate || 'Gate'})`
                        : ticket.status === 'CANCELLED' && ticket.cancelled_at
                          ? `Cancelled at ${new Date(ticket.cancelled_at).toLocaleString()}`
                          : `Issued ${new Date(ticket.created_at).toLocaleString()}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedQrTicket(ticket)}
                    >
                      <QrCode className="h-4 w-4 text-[#D4AF37]" />
                      QR
                    </Button>

                    {ticket.status === 'UNUSED' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmCancelTicket(ticket)}
                        className="border-red-500/40 text-red-300 hover:bg-red-600/15 hover:text-red-200"
                      >
                        <Ban className="h-4 w-4" />
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {tickets.length > 0 ? (
            <div className="mt-5 flex items-center justify-between border-t border-[#434240] pt-4 text-xs text-[#A6A6A6]">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      </Container>

      {/* Cancel Confirmation Dialog */}
      {confirmCancelTicket ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#434240] bg-[#202020] p-6 shadow-2xl">
            <h2 id="cancel-dialog-title" className="text-lg font-bold text-white">
              Cancel Ticket {confirmCancelTicket.ticket_number}?
            </h2>
            <p className="mt-2 text-sm text-[#A6A6A6]">
              This immediately invalidates the pass so it will be rejected at all entry gates.
            </p>
            <div className="mt-6 flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmCancelTicket(null)}
                disabled={Boolean(cancellingId)}
                className="flex-1"
              >
                Keep Active
              </Button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={Boolean(cancellingId)}
                className="min-h-11 flex-1 rounded-xl bg-[#DC2626] px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancellingId ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <TicketQrModal ticket={selectedQrTicket} onClose={() => setSelectedQrTicket(null)} />
    </section>
  );
}
