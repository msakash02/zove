import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Layers,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  TicketPlus,
} from 'lucide-react';
import { TicketQrModal } from '@/components/TicketQrModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import {
  fetchTicketsForExport,
  fetchTicketsPage,
  generateTicketBatch,
  TICKET_CATEGORIES,
} from '@/services/ticketService';
import { generateTicketsPdf } from '@/utils/pdfGenerator';

const BATCH_OPTIONS = [25, 50, 100, 250];
const PAGE_SIZE = 20;
const PDF_RANGES = [
  { label: 'All (1–500)', start: 1, end: 500 },
  { label: '1–100', start: 1, end: 100 },
  { label: '101–200', start: 101, end: 200 },
  { label: '201–300', start: 201, end: 300 },
  { label: '301–400', start: 301, end: 400 },
  { label: '401–500', start: 401, end: 500 },
];

const STATUS_BADGE_TONE = {
  UNUSED: 'gold',
  USED: 'approved',
  CANCELLED: 'duplicate',
};

/**
 * Admin Ticket Generation & Printable PDF Export Page.
 */
export function TicketGenerationPage() {
  const { stats, loading: statsLoading, refresh: refreshStats } = useDashboardStats('NY27');

  const [category, setCategory] = useState(TICKET_CATEGORIES[0]);
  const [batchSize, setBatchSize] = useState(100);
  const [generating, setGenerating] = useState(false);
  const [batchStatusText, setBatchStatusText] = useState('');
  const [actionError, setActionError] = useState('');
  const [lastResult, setLastResult] = useState(null);

  const [tickets, setTickets] = useState([]);
  const [totalTicketsCount, setTotalTicketsCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [listLoading, setListLoading] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState(null);
  const [pdfRangeIndex, setPdfRangeIndex] = useState(0);
  const [pdfIncludeUsed, setPdfIncludeUsed] = useState(false);
  const [pdfExporting, setPdfExporting] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(null);

  const eventId = stats?.event?.id;
  const maxTickets = stats?.event?.max_tickets ?? 500;
  const totalGenerated = stats?.total_generated ?? 0;
  const remainingCapacity = stats?.remaining_capacity ?? maxTickets;
  const isComplete = totalGenerated >= maxTickets;
  const nextNumberLabel = isComplete
    ? 'All 500 issued'
    : `NY27-${String(totalGenerated + 1).padStart(4, '0')}`;

  const loadTicketsList = useCallback(async () => {
    if (!eventId) return;
    setListLoading(true);
    try {
      const result = await fetchTicketsPage({
        eventId,
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter,
      });
      setTickets(result.tickets);
      setTotalTicketsCount(result.count);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load generated tickets.');
    } finally {
      setListLoading(false);
    }
  }, [eventId, page, statusFilter]);

  useEffect(() => {
    if (!eventId) return undefined;
    let active = true;

    fetchTicketsPage({
      eventId,
      page,
      pageSize: PAGE_SIZE,
      status: statusFilter,
    })
      .then((result) => {
        if (!active) return;
        setTickets(result.tickets);
        setTotalTicketsCount(result.count);
      })
      .catch((err) => {
        if (!active) return;
        setActionError(err instanceof Error ? err.message : 'Unable to load generated tickets.');
      })
      .finally(() => {
        if (active) {
          setListLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [eventId, page, statusFilter]);

  const handleGenerateSingleBatch = async () => {
    if (generating || isComplete) return;
    setActionError('');
    setLastResult(null);
    setGenerating(true);

    const requested = Math.min(batchSize, remainingCapacity);
    setBatchStatusText(`Generating ${requested} unique tickets (${category})...`);

    try {
      const res = await generateTicketBatch({
        eventCode: 'NY27',
        batchSize: requested,
        category,
      });
      setLastResult(res);
      setBatchStatusText('');
      await refreshStats();
      await loadTicketsList();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Batch generation failed.');
      setBatchStatusText('');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateAllRemaining = async () => {
    if (generating || isComplete) return;
    setActionError('');
    setLastResult(null);
    setGenerating(true);

    let remaining = remainingCapacity;
    let totalAddedNow = 0;
    let firstTicket = null;
    let lastTicket = null;
    let batchIndex = 1;
    const totalBatches = Math.ceil(remaining / 100);

    try {
      while (remaining > 0) {
        const size = Math.min(100, remaining);
        setBatchStatusText(
          `Running batch ${batchIndex} of ${totalBatches} (${size} tickets)...`
        );

        const res = await generateTicketBatch({
          eventCode: 'NY27',
          batchSize: size,
          category,
        });

        if (!res || res.generated_count === 0) {
          break;
        }

        if (!firstTicket) {
          firstTicket = res.first_ticket;
        }
        lastTicket = res.last_ticket;
        totalAddedNow += res.generated_count;
        remaining = res.remaining_capacity;
        batchIndex += 1;
      }

      setLastResult({
        generated_count: totalAddedNow,
        first_ticket: firstTicket,
        last_ticket: lastTicket,
        completed: remaining === 0,
      });
      await refreshStats();
      await loadTicketsList();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Batch generation interrupted.');
      await refreshStats();
      await loadTicketsList();
    } finally {
      setBatchStatusText('');
      setGenerating(false);
    }
  };

  const handleExportPdf = async () => {
    if (!eventId || pdfExporting) return;
    setActionError('');
    setPdfExporting(true);
    setPdfProgress({ current: 0, total: 1, phase: 'Fetching tickets from Supabase...' });

    const range = PDF_RANGES[pdfRangeIndex] ?? PDF_RANGES[0];

    try {
      const exportTickets = await fetchTicketsForExport({
        eventId,
        status: pdfIncludeUsed ? 'ALL' : 'UNUSED',
        startSeq: range.start,
        endSeq: range.end,
      });

      if (exportTickets.length === 0) {
        throw new Error('No matching tickets found in the selected range.');
      }

      const fileSuffix = pdfIncludeUsed ? 'all-statuses' : 'unused';
      await generateTicketsPdf(exportTickets, {
        fileName: `NY27-Tickets-${range.start}-to-${range.end}-${fileSuffix}.pdf`,
        onProgress: (info) => setPdfProgress(info),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to generate PDF.');
    } finally {
      setPdfExporting(false);
      setPdfProgress(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalTicketsCount / PAGE_SIZE));

  return (
    <section className="py-8 sm:py-12">
      <Container>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button to="/admin" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
          <Badge tone={isComplete ? 'approved' : 'gold'}>
            {totalGenerated} / {maxTickets} Generated
          </Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Left Column: Batch Generator + A4 PDF Export */}
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37] uppercase">
                <TicketPlus className="h-4 w-4" />
                Batch Ticket Generator
              </div>
              <CardTitle className="mt-2 text-xl sm:text-2xl">
                Generate NY27 Tickets
              </CardTitle>
              <CardDescription>
                Sequential numbers NY27-0001 to NY27-0500 with cryptographically random QR
                tokens. Page refreshes never create duplicates.
              </CardDescription>

              <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#434240] bg-[#0C1015] p-3.5 text-sm">
                <div>
                  <p className="text-xs text-[#A6A6A6]">Next Ticket</p>
                  <p className="mt-0.5 font-semibold text-white">
                    {statsLoading ? '...' : nextNumberLabel}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#A6A6A6]">Remaining</p>
                  <p className="mt-0.5 font-semibold text-[#D4AF37]">
                    {statsLoading ? '...' : remainingCapacity}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="ticket-category"
                    className="block text-xs font-semibold text-[#A6A6A6] uppercase"
                  >
                    Pass Category for Batch
                  </label>
                  <select
                    id="ticket-category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    disabled={generating || isComplete}
                    className="mt-2 min-h-11 w-full rounded-xl border border-[#434240] bg-[#0C1015] px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    {TICKET_CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#A6A6A6] uppercase">
                    Batch Size
                  </span>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {BATCH_OPTIONS.map((size) => (
                      <button
                        key={size}
                        type="button"
                        disabled={generating || isComplete}
                        onClick={() => setBatchSize(size)}
                        className={`min-h-11 rounded-xl border text-sm font-semibold transition-colors ${
                          batchSize === size
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E6C15A]'
                            : 'border-[#434240] bg-[#0C1015] text-[#A6A6A6] hover:text-white'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {batchStatusText ? (
                <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-xs font-medium text-[#E6C15A]">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  <span>{batchStatusText}</span>
                </div>
              ) : null}

              {actionError ? (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-red-500/40 bg-red-600/15 px-4 py-3 text-xs text-red-300"
                >
                  {actionError}
                </div>
              ) : null}

              {lastResult && lastResult.generated_count > 0 ? (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-green-500/40 bg-green-600/15 px-4 py-3 text-xs text-green-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-400" />
                  <span>
                    Generated {lastResult.generated_count} tickets ({lastResult.first_ticket} to{' '}
                    {lastResult.last_ticket}).
                  </span>
                </div>
              ) : null}

              <div className="mt-6 flex flex-col gap-3">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={generating || isComplete}
                  onClick={handleGenerateSingleBatch}
                  className="w-full"
                >
                  {isComplete
                    ? 'All 500 Tickets Generated'
                    : `Generate Batch (${Math.min(batchSize, remainingCapacity)})`}
                </Button>

                {!isComplete ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={generating}
                    onClick={handleGenerateAllRemaining}
                    className="w-full"
                  >
                    <Layers className="h-4 w-4 text-[#D4AF37]" />
                    Generate All Remaining ({remainingCapacity}) in Batches
                  </Button>
                ) : null}
              </div>
            </Card>

            {/* Printable A4 PDF Export Panel */}
            <Card>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37] uppercase">
                <Printer className="h-4 w-4" />
                A4 Printable PDF Export
              </div>
              <CardTitle className="mt-2 text-xl">Download Printable Tickets</CardTitle>
              <CardDescription>
                Formats 4 New Year passes per A4 sheet with large QR codes, venue details, and
                one-time entry disclaimer.
              </CardDescription>

              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="pdf-range"
                    className="block text-xs font-semibold text-[#A6A6A6] uppercase"
                  >
                    Ticket Range
                  </label>
                  <select
                    id="pdf-range"
                    value={pdfRangeIndex}
                    onChange={(event) => setPdfRangeIndex(Number(event.target.value))}
                    disabled={pdfExporting}
                    className="mt-2 min-h-11 w-full rounded-xl border border-[#434240] bg-[#0C1015] px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    {PDF_RANGES.map((range, idx) => (
                      <option key={range.label} value={idx}>
                        {range.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-xs text-[#A6A6A6]">
                  <input
                    type="checkbox"
                    checked={pdfIncludeUsed}
                    onChange={(event) => setPdfIncludeUsed(event.target.checked)}
                    disabled={pdfExporting}
                    className="h-4 w-4 rounded border-[#434240] bg-[#0C1015] accent-[#D4AF37]"
                  />
                  Include USED &amp; CANCELLED tickets (default exports UNUSED only)
                </label>
              </div>

              {pdfProgress ? (
                <div className="mt-4 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-3 text-xs text-[#E6C15A]">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>{pdfProgress.phase}</span>
                  </div>
                </div>
              ) : null}

              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={pdfExporting || totalGenerated === 0}
                onClick={handleExportPdf}
                className="mt-5 w-full"
              >
                <FileDown className="h-4 w-4" />
                {pdfExporting ? 'Building A4 PDF...' : 'Download Printable A4 PDF'}
              </Button>
            </Card>
          </div>

          {/* Right Column: Generated Tickets Registry with QR Preview */}
          <Card className="lg:col-span-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Issued Tickets Registry</CardTitle>
                <CardDescription>
                  Showing {totalTicketsCount} ticket(s). Tap View QR on any pass to inspect or
                  download.
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter by ticket status"
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
                    setPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-[#434240] bg-[#0C1015] px-3 text-xs font-medium text-white focus:border-[#D4AF37] focus:outline-none"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="UNUSED">UNUSED</option>
                  <option value="USED">USED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={loadTicketsList}
                  disabled={listLoading}
                  aria-label="Reload tickets"
                >
                  <RefreshCw className={`h-4 w-4 ${listLoading ? 'animate-spin' : ''}`} />
                </Button>
              </div>
            </div>

            {tickets.length === 0 ? (
              <div className="mt-8 rounded-xl border border-[#434240] bg-[#0C1015] p-8 text-center">
                <p className="text-sm font-medium text-white">
                  {listLoading ? 'Loading tickets...' : 'No tickets generated yet.'}
                </p>
                <p className="mt-1 text-xs text-[#A6A6A6]">
                  Use the generator on the left to create NY27-0001 through NY27-0500.
                </p>
              </div>
            ) : (
              <>
                <div className="mt-5 space-y-2.5">
                  {tickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="flex flex-col gap-3 rounded-xl border border-[#434240] bg-[#0C1015] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-white">
                            {ticket.ticket_number}
                          </span>
                          <Badge tone={STATUS_BADGE_TONE[ticket.status] || 'neutral'}>
                            {ticket.status}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-[#A6A6A6]">
                          {ticket.category} &bull; Token:{' '}
                          <span className="font-mono">{ticket.qr_token.slice(0, 10)}••••</span>
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedTicket(ticket)}
                        className="self-start sm:self-auto"
                      >
                        <QrCode className="h-4 w-4 text-[#D4AF37]" />
                        View QR
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#434240] pt-4 text-xs text-[#A6A6A6]">
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || listLoading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Prev
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages || listLoading}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      </Container>

      <TicketQrModal ticket={selectedTicket} onClose={() => setSelectedTicket(null)} />
    </section>
  );
}
