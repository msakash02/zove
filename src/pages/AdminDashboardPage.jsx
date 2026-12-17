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
import { useDashboardStats } from '@/hooks/useDashboardStats';
import {
  fetchTicketsForExport,
  generateTicketBatch,
  TICKET_CATEGORIES,
} from '@/services/ticketService';

const BATCH_OPTIONS = [
  { label: '50', value: 50 },
  { label: '100', value: 100 },
  { label: 'All', value: 'ALL' },
];

const PDF_RANGES = [
  { label: 'All Issued (1–500)', start: 1, end: 500 },
  { label: 'Batch 1–100', start: 1, end: 100 },
  { label: 'Batch 101–200', start: 101, end: 200 },
  { label: 'Batch 201–300', start: 201, end: 300 },
  { label: 'Batch 301–400', start: 301, end: 400 },
  { label: 'Batch 401–500', start: 401, end: 500 },
];

/**
 * Pastel Bento Admin Dashboard matching reference layout.
 */
export function AdminDashboardPage() {
  const { stats, loading, refreshing, error, refresh } = useDashboardStats('NY27');

  const [category, setCategory] = useState(TICKET_CATEGORIES[0]);
  const [batchChoice, setBatchChoice] = useState(100);
  const [generating, setGenerating] = useState(false);
  const [batchStatus, setBatchStatus] = useState('');
  const [genError, setGenError] = useState('');
  const [lastBatchResult, setLastBatchResult] = useState(null);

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
  const isComplete = totalGenerated >= maxTickets;
  const progressPct = Math.min(Math.round((totalGenerated / maxTickets) * 100), 100);

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (progressPct / 100) * ringCircumference;

  const handleGenerate = async () => {
    if (generating || isComplete) return;
    setGenError('');
    setLastBatchResult(null);
    setGenerating(true);

    try {
      if (batchChoice === 'ALL') {
        let remaining = remainingCapacity;
        let added = 0;
        let batchNum = 1;
        const totalBatches = Math.ceil(remaining / 100);

        while (remaining > 0) {
          const size = Math.min(100, remaining);
          setBatchStatus(`Batch ${batchNum}/${totalBatches} (${size})...`);
          const res = await generateTicketBatch({
            eventCode: 'NY27',
            batchSize: size,
            category,
          });
          if (!res || res.generated_count === 0) break;
          added += res.generated_count;
          remaining = res.remaining_capacity;
          batchNum += 1;
        }
        setLastBatchResult({ generated_count: added });
      } else {
        const size = Math.min(Number(batchChoice), remainingCapacity);
        setBatchStatus(`Creating ${size} passes...`);
        const res = await generateTicketBatch({
          eventCode: 'NY27',
          batchSize: size,
          category,
        });
        setLastBatchResult(res);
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
        startSeq: range.start,
        endSeq: range.end,
      });

      if (exportTickets.length === 0) {
        throw new Error(
          pdfIncludeUsed
            ? 'No tickets found in this range.'
            : 'No unused tickets in this range. Check "Include approved & cancelled passes" or pick another range.'
        );
      }

      const suffix = pdfIncludeUsed ? 'all' : 'pending';
      const { generateTicketsPdf } = await import('@/utils/pdfGenerator');
      const result = await generateTicketsPdf(exportTickets, {
        fileName: `ECLIPSE2027-Passes-${range.start}-${range.end}-${suffix}.pdf`,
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

      {/* Soft Lavender Progress Ring + 4-Column Metric Bar Card */}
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

        <div className="mt-5 grid grid-cols-4 gap-2 border-t border-[#111315]/10 pt-3.5 text-center">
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

      {/* Butter Yellow Card: Generate Unique Passes */}
      <div className="rounded-[28px] bg-[#F6DC74] p-5 text-[#111315]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111315]">Generate Passes</h2>
            <p className="mt-0.5 text-xs font-medium text-[#111315]/75">
              Unique codes (NY27-XXXX-XXXX) &bull; {remainingCapacity} left
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#111315]">
            <TicketPlus className="h-4 w-4" />
          </span>
        </div>

        <div className="mt-4 space-y-2.5">
          <select
            aria-label="Pass category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            disabled={generating || isComplete}
            className="min-h-11 w-full rounded-2xl border border-[#111315]/15 bg-white px-3.5 text-xs font-semibold text-[#111315] focus:border-[#111315] focus:outline-none"
          >
            {TICKET_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-2">
            {BATCH_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                disabled={generating || isComplete}
                onClick={() => setBatchChoice(opt.value)}
                className={`min-h-10 rounded-full text-xs font-bold transition-colors ${
                  batchChoice === opt.value
                    ? 'bg-[#111315] text-white'
                    : 'bg-white/85 text-[#111315] hover:bg-white'
                }`}
              >
                {opt.label === 'All' ? `All (${remainingCapacity})` : `${opt.label} passes`}
              </button>
            ))}
          </div>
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
            <span>Generated {lastBatchResult.generated_count} unique passes.</span>
          </div>
        ) : null}

        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={generating || isComplete}
          onClick={handleGenerate}
          className="mt-4 w-full"
        >
          <span>
            {isComplete
              ? 'All 500 Passes Issued'
              : batchChoice === 'ALL'
                ? `Generate All (${remainingCapacity})`
                : `Generate ${Math.min(Number(batchChoice), remainingCapacity)} Passes`}
          </span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Blush Pink Card: Printable A4 PDF */}
      <div className="rounded-[28px] bg-[#F5CBE4] p-5 text-[#111315]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111315]">Download A4 PDF</h2>
            <p className="mt-0.5 text-xs font-medium text-[#111315]/75">
              3 printable passes per A4 sheet
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#111315]">
            <FileDown className="h-4 w-4" />
          </span>
        </div>

        <div className="mt-4 space-y-2.5">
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
