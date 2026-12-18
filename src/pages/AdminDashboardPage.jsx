import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileDown,
  History,
  ListChecks,
  Loader2,
  RefreshCw,
  TicketPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import {
  fetchTicketsForExport,
  generateTicketBatch,
  TICKET_TIERS,
} from '@/services/ticketService';

const BATCH_OPTIONS = [
  { label: '50', value: 50 },
  { label: '100', value: 100 },
  { label: 'All', value: 'ALL' },
];

const PDF_RANGES = [
  { label: 'All Tickets in Selected Type', start: 1, end: 500 },
  { label: 'Tickets 1–100', start: 1, end: 100 },
  { label: 'Tickets 101–200', start: 101, end: 200 },
  { label: 'Tickets 201–300', start: 201, end: 300 },
  { label: 'Tickets 301–400', start: 301, end: 400 },
  { label: 'Tickets 401–500', start: 401, end: 500 },
];

/**
 * Pastel Bento Admin Dashboard supporting two 250-ticket tiers (₹1,299 & ₹999).
 */
export function AdminDashboardPage() {
  const { isAdmin } = useAuth();
  const { stats, loading, refreshing, error, refresh } = useDashboardStats('NY27');

  const [selectedTierValue, setSelectedTierValue] = useState(TICKET_TIERS[0].value);
  const [batchChoice, setBatchChoice] = useState(50);
  const [generating, setGenerating] = useState(false);
  const [batchStatus, setBatchStatus] = useState('');
  const [genError, setGenError] = useState('');
  const [lastBatchResult, setLastBatchResult] = useState(null);

  const [pdfCategory, setPdfCategory] = useState(TICKET_TIERS[0].value);
  const [pdfRangeIndex, setPdfRangeIndex] = useState(0);
  const [pdfIncludeUsed, setPdfIncludeUsed] = useState(false);
  const [pdfExporting, setPdfExporting] = useState(false);
  const [pdfProgress, setPdfProgress] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [readyPdf, setReadyPdf] = useState(null);
  const activeBlobUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  const eventId = stats?.event?.id;
  const maxTickets = stats?.event?.max_tickets ?? 500;
  const totalGenerated = stats?.total_generated ?? 0;
  const remainingCapacity = stats?.remaining_capacity ?? maxTickets;
  const progressPct = Math.min(Math.round((totalGenerated / maxTickets) * 100), 100);

  const activeTier =
    TICKET_TIERS.find((t) => t.value === selectedTierValue) || TICKET_TIERS[0];
  const tierGenerated = stats?.categories?.[activeTier.value] ?? 0;
  const tierRemaining = Math.min(
    Math.max(activeTier.maxCount - tierGenerated, 0),
    remainingCapacity
  );
  const isTierComplete = tierRemaining <= 0;

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (progressPct / 100) * ringCircumference;

  const handleGenerate = async () => {
    if (generating || isTierComplete) return;
    setGenError('');
    setLastBatchResult(null);
    setGenerating(true);

    try {
      if (batchChoice === 'ALL') {
        let remaining = tierRemaining;
        let added = 0;
        let batchNum = 1;
        const totalBatches = Math.ceil(remaining / 100);

        while (remaining > 0) {
          const size = Math.min(100, remaining);
          setBatchStatus(`Batch ${batchNum}/${totalBatches} (${size})...`);
          const res = await generateTicketBatch({
            eventCode: 'NY27',
            batchSize: size,
            category: activeTier.value,
          });
          if (!res || res.generated_count === 0) break;
          added += res.generated_count;
          remaining = Math.min(res.category_remaining ?? 0, res.remaining_capacity ?? 0);
          batchNum += 1;
        }
        setLastBatchResult({ generated_count: added, category: activeTier.shortLabel });
      } else {
        const size = Math.min(Number(batchChoice), tierRemaining);
        setBatchStatus(`Creating ${size} ${activeTier.shortLabel} passes...`);
        const res = await generateTicketBatch({
          eventCode: 'NY27',
          batchSize: size,
          category: activeTier.value,
        });
        setLastBatchResult({ ...res, category: activeTier.shortLabel });
      }

      await refresh();
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Generation failed.');
      await refresh();
    } finally {
      setBatchStatus('');
      setGenerating(false);
    }
  };

  const handleExportPdf = async () => {
    if (!eventId || pdfExporting) return;
    setPdfError('');
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
    setReadyPdf(null);
    setPdfExporting(true);
    setPdfProgress('Loading tickets...');

    const range = PDF_RANGES[pdfRangeIndex] ?? PDF_RANGES[0];

    try {
      const exportTickets = await fetchTicketsForExport({
        eventId,
        status: pdfIncludeUsed ? 'ALL' : 'UNUSED',
        category: pdfCategory,
        startIndex: range.start,
        endIndex: range.end,
      });

      if (exportTickets.length === 0) {
        throw new Error(
          pdfIncludeUsed
            ? 'No tickets found for this pass type and range.'
            : 'No unused tickets found. Check "Include approved & cancelled passes" or switch pass type.'
        );
      }

      const tierSlug =
        pdfCategory === TICKET_TIERS[0].value
          ? '1299'
          : pdfCategory === TICKET_TIERS[1].value
            ? '999'
            : 'all-tiers';
      const suffix = pdfIncludeUsed ? 'all' : 'pending';
      const { generateTicketsPdf } = await import('@/utils/pdfGenerator');
      const result = await generateTicketsPdf(exportTickets, {
        fileName: `ECLIPSE2027-${tierSlug}-${range.start}-${range.end}-${suffix}.pdf`,
        onProgress: (info) => setPdfProgress(info.phase),
      });

      activeBlobUrlRef.current = result.blobUrl;
      setReadyPdf(result);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setPdfExporting(false);
      setPdfProgress('');
    }
  };

  return (
    <div className="space-y-3.5 pt-1">
      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#F7BCB7] px-4 py-3 text-xs font-semibold text-[#111315]"
        >
          {error}
        </div>
      ) : null}

      {/* Soft Lavender Progress Ring + 4-Column Metric Bar + Tier Split */}
      <div className="rounded-[28px] bg-[#D8D4FA] p-5 text-[#111315]">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#111315]/75">Pass Issuance</span>
              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                aria-label="Refresh stats"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-[#111315] hover:bg-white"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <p className="mt-1 text-4xl font-extrabold tracking-tight text-[#111315] tabular-nums">
              {loading && !stats ? '—' : `${progressPct}%`}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#111315]/75">
              {totalGenerated} of {maxTickets} issued
            </p>
          </div>

          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/75">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke="#E8E5FD"
                strokeWidth="5.5"
              />
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke="#111315"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-xs font-bold text-[#111315] tabular-nums">
              {remainingCapacity}
            </span>
          </div>
        </div>

        {/* 250 + 250 Tier Split Pills */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {TICKET_TIERS.map((tier) => (
            <div key={tier.value} className="rounded-2xl bg-white/70 px-3 py-2">
              <p className="text-[11px] font-bold text-[#111315]">
                {tier.shortLabel} &bull; {tier.price}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[#5E5D58] tabular-nums">
                {stats?.categories?.[tier.value] ?? 0} / {tier.maxCount}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[#111315]/10 pt-3.5 text-center">
          <div>
            <p className="text-[11px] font-medium text-[#111315]/70">Approved</p>
            <p className="mt-0.5 text-base font-extrabold text-[#15803D] tabular-nums">
              {stats ? stats.total_used : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#111315]/70">Pending</p>
            <p className="mt-0.5 text-base font-extrabold text-[#111315] tabular-nums">
              {stats ? stats.total_unused : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#111315]/70">Cancelled</p>
            <p className="mt-0.5 text-base font-extrabold text-[#5E5D58] tabular-nums">
              {stats ? stats.total_cancelled : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#111315]/70">Dupes</p>
            <p className="mt-0.5 text-base font-extrabold text-[#B91C1C] tabular-nums">
              {stats ? stats.total_duplicate_attempts : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Admin-only Generate Passes & Download A4 PDF Cards */}
      {isAdmin ? (
        <>
          {/* Butter Yellow Card: Generate 250 + 250 Passes */}
          <div className="rounded-[28px] bg-[#F6DC74] p-5 text-[#111315]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111315]">Generate Passes</h2>
            <p className="mt-0.5 text-xs font-medium text-[#111315]/75">
              {activeTier.shortLabel} ({activeTier.price}) &bull; {tierRemaining} left of 250
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#111315]">
            <TicketPlus className="h-4 w-4" />
          </span>
        </div>

        {/* 2-Tier Toggle */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {TICKET_TIERS.map((tier) => {
            const selected = tier.value === activeTier.value;
            return (
              <button
                key={tier.value}
                type="button"
                disabled={generating}
                onClick={() => setSelectedTierValue(tier.value)}
                className={`rounded-2xl px-3 py-2.5 text-left transition-colors ${
                  selected
                    ? 'bg-[#111315] text-white'
                    : 'bg-white/85 text-[#111315] hover:bg-white'
                }`}
              >
                <p className="text-xs font-bold">{tier.shortLabel}</p>
                <p className={`text-[11px] font-semibold ${selected ? 'text-[#F6DC74]' : 'text-[#5E5D58]'}`}>
                  {tier.price} &bull; {stats?.categories?.[tier.value] ?? 0}/250
                </p>
              </button>
            );
          })}
        </div>

        <p className="mt-2.5 rounded-2xl bg-white/65 px-3 py-2 text-[11px] font-medium text-[#111315]">
          {activeTier.perks.join(' • ')}
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {BATCH_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              type="button"
              disabled={generating || isTierComplete}
              onClick={() => setBatchChoice(opt.value)}
              className={`min-h-10 rounded-full text-xs font-bold transition-colors ${
                batchChoice === opt.value
                  ? 'bg-[#111315] text-white'
                  : 'bg-white/85 text-[#111315] hover:bg-white'
              }`}
            >
              {opt.label === 'All' ? `All (${tierRemaining})` : `${opt.label} passes`}
            </button>
          ))}
        </div>

        {batchStatus ? (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/85 px-3.5 py-2.5 text-xs font-semibold text-[#111315]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{batchStatus}</span>
          </div>
        ) : null}

        {genError ? (
          <div
            role="alert"
            className="mt-3 rounded-2xl bg-[#F7BCB7] px-3.5 py-2.5 text-xs font-semibold text-[#111315]"
          >
            {genError}
          </div>
        ) : null}

        {lastBatchResult?.generated_count > 0 ? (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-xs font-semibold text-[#15803D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Generated {lastBatchResult.generated_count} {lastBatchResult.category} passes.
            </span>
          </div>
        ) : null}

        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={generating || isTierComplete}
          onClick={handleGenerate}
          className="mt-4 w-full"
        >
          <span>
            {isTierComplete
              ? `250 ${activeTier.shortLabel} Issued`
              : batchChoice === 'ALL'
                ? `Generate All (${tierRemaining})`
                : `Generate ${Math.min(Number(batchChoice), tierRemaining)} Passes`}
          </span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Blush Pink Card: Printable A4 PDF per Ticket Type */}
      <div className="rounded-[28px] bg-[#F5CBE4] p-5 text-[#111315]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111315]">Download A4 PDF</h2>
            <p className="mt-0.5 text-xs font-medium text-[#111315]/75">
              3 passes per A4 page &bull; 3&Prime; tall
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#111315]">
            <FileDown className="h-4 w-4" />
          </span>
        </div>

        <div className="mt-4 space-y-2.5">
          <select
            aria-label="PDF pass type"
            value={pdfCategory}
            onChange={(event) => setPdfCategory(event.target.value)}
            disabled={pdfExporting}
            className="min-h-11 w-full rounded-2xl border border-[#111315]/15 bg-white px-3.5 text-xs font-semibold text-[#111315] focus:border-[#111315] focus:outline-none"
          >
            {TICKET_TIERS.map((tier) => (
              <option key={tier.value} value={tier.value}>
                {tier.value}
              </option>
            ))}
            <option value="ALL">All Pass Types Combined</option>
          </select>

          <select
            aria-label="PDF ticket range"
            value={pdfRangeIndex}
            onChange={(event) => setPdfRangeIndex(Number(event.target.value))}
            disabled={pdfExporting}
            className="min-h-11 w-full rounded-2xl border border-[#111315]/15 bg-white px-3.5 text-xs font-semibold text-[#111315] focus:border-[#111315] focus:outline-none"
          >
            {PDF_RANGES.map((range, index) => (
              <option key={range.label} value={index}>
                {range.label}
              </option>
            ))}
          </select>

          <label className="flex min-h-9 cursor-pointer items-center gap-2 px-1 text-xs font-medium text-[#111315]/85">
            <input
              type="checkbox"
              checked={pdfIncludeUsed}
              onChange={(event) => setPdfIncludeUsed(event.target.checked)}
              disabled={pdfExporting}
              className="h-4 w-4 rounded border-[#111315]/30 accent-[#111315]"
            />
            Include approved &amp; cancelled passes
          </label>
        </div>

        {pdfProgress ? (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/85 px-3.5 py-2.5 text-xs font-semibold text-[#111315]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{pdfProgress}</span>
          </div>
        ) : null}

        {pdfError ? (
          <div
            role="alert"
            className="mt-3 rounded-2xl bg-[#DC2626] px-3.5 py-2.5 text-xs font-semibold text-white"
          >
            {pdfError}
          </div>
        ) : null}

        {readyPdf ? (
          <a
            href={readyPdf.blobUrl}
            download={readyPdf.fileName}
            className="mt-3 flex min-h-10 items-center justify-center gap-2 rounded-2xl bg-white px-3.5 py-2 text-xs font-bold text-[#15803D]"
          >
            <Download className="h-4 w-4" />
            <span>PDF Ready ({readyPdf.ticketCount} passes) — Tap to Save</span>
          </a>
        ) : null}

            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={pdfExporting || totalGenerated === 0}
              onClick={handleExportPdf}
              className="mt-4 w-full"
            >
              <span>{pdfExporting ? 'Building PDF...' : 'Download PDF'}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </>
      ) : null}

      {/* 2-Column Mint & Peach Bento Quick Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/admin/tickets"
          className="flex flex-col justify-between rounded-[24px] bg-[#CBEBEB] p-4 text-[#111315] transition-transform active:scale-[0.98]"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm font-bold">Tickets</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#111315]">
              <ListChecks className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-1 text-[11px] font-medium text-[#111315]/75">Approved &amp; pending</p>
          <div className="mt-4 flex items-center justify-between text-xs font-bold">
            <span>Check</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        <Link
          to="/admin/scans"
          className="flex flex-col justify-between rounded-[24px] bg-[#F7D9BE] p-4 text-[#111315] transition-transform active:scale-[0.98]"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm font-bold">History</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#111315]">
              <History className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-1 text-[11px] font-medium text-[#111315]/75">Duplicate QR logs</p>
          <div className="mt-4 flex items-center justify-between text-xs font-bold">
            <span>Check</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>
      </div>
    </div>
  );
}
