import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  downloadScanLogsCsv,
  fetchDuplicateScanSummary,
  fetchScanLogsForExport,
  fetchScanLogsPage,
  SCAN_STATUS_FILTERS,
} from '@/services/scanHistoryService';
import { supabase } from '@/services/supabase';

const PAGE_SIZE = 30;
const GATE_FILTERS = ['ALL', 'GATE-A', 'GATE-B', 'VIP-GATE', 'ADMIN-DESK'];

/**
 * Pastel Bento Scan History Page with Coral Repeated QR Alerts & White Inner-Scroll Log.
 */
export function ScanHistoryPage() {
  const { isAdmin } = useAuth();
  const [logs, setLogs] = useState([]);
  const [duplicates, setDuplicates] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [gateFilter, setGateFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [logsRes, dupRes] = await Promise.all([
        fetchScanLogsPage({
          page,
          pageSize: PAGE_SIZE,
          status: statusFilter,
          gateId: gateFilter,
          search: searchQuery,
        }),
        fetchDuplicateScanSummary('NY27').catch(() => []),
      ]);
      setLogs(logsRes.logs);
      setTotalCount(logsRes.count);
      setDuplicates(dupRes);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scan history.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, gateFilter, searchQuery]);

  useEffect(() => {
    let active = true;

    const loadQuietly = () => {
      Promise.all([
        fetchScanLogsPage({
          page,
          pageSize: PAGE_SIZE,
          status: statusFilter,
          gateId: gateFilter,
          search: searchQuery,
        }),
        fetchDuplicateScanSummary('NY27').catch(() => []),
      ])
        .then(([logsRes, dupRes]) => {
          if (!active) return;
          setLogs(logsRes.logs);
          setTotalCount(logsRes.count);
          setDuplicates(dupRes);
          setError('');
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Unable to load scan history.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    loadQuietly();

    if (!supabase) return undefined;

    const channel = supabase
      .channel('admin-scan-history')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'scan_logs' },
        () => {
          if (debounceRef.current) clearTimeout(debounceRef.current);
          debounceRef.current = setTimeout(() => {
            if (active) loadQuietly();
          }, 300);
        }
      )
      .subscribe();

    return () => {
      active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [page, statusFilter, gateFilter, searchQuery]);

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    setError('');
    try {
      const rows = await fetchScanLogsForExport({
        status: statusFilter,
        gateId: gateFilter,
        search: searchQuery,
      });
      if (rows.length === 0) {
        throw new Error('No scan logs match the current filters.');
      }
      downloadScanLogsCsv(rows, `NY27-Scan-History-${statusFilter.toLowerCase()}.csv`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export scan history.');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-3.5 pt-1">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111315]">History</h1>
          <p className="text-xs font-medium text-[#5E5D58]">Gate scans &amp; duplicate QR alerts</p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin ? (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportCsv}
              aria-label="Export scan CSV"
              title="Export CSV"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#111315] text-white disabled:opacity-45"
            >
              <FileSpreadsheet className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={reloadAll}
            disabled={loading}
            aria-label="Refresh scan history"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DFD3] bg-white text-[#111315]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Coral Rose Bento Card: Repeated QR Scans */}
      <div className="rounded-[24px] bg-[#F7BCB7] p-4 text-[#111315]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#B91C1C]">
              <ShieldAlert className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-sm font-bold">Repeated QRs ({duplicates.length})</h2>
          </div>
          {searchInput ? (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="rounded-full bg-[#111315] px-2.5 py-1 text-[11px] font-bold text-white"
            >
              Clear
            </button>
          ) : null}
        </div>

        {duplicates.length === 0 ? (
          <p className="mt-2.5 text-xs font-medium text-[#111315]/75">
            No QR code has been scanned twice yet.
          </p>
        ) : (
          <div className="inner-scroll mt-3 max-h-32 space-y-2 overflow-y-auto pr-1">
            {duplicates.map((dup) => (
              <button
                key={dup.ticket_number}
                type="button"
                onClick={() => {
                  setSearchInput(dup.ticket_number);
                  setStatusFilter('ALL');
                }}
                className="flex w-full items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-left shadow-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-xs font-bold text-[#111315]">
                      {dup.ticket_number}
                    </span>
                    <span className="shrink-0 rounded-full bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-white">
                      {dup.total_scans}x
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-[#5E5D58]">
                    {dup.approved_scans} ok &middot; {dup.duplicate_attempts} blocked &middot;{' '}
                    {(dup.gates || []).join(', ')}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-[#5E5D58]">
                  {new Date(dup.last_scanned_at).toLocaleTimeString()}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-2">
        <div className="relative col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#5E5D58]" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search code or staff..."
            aria-label="Search scan logs"
            className="min-h-11 w-full rounded-full border border-[#E2DFD3] bg-white py-2 pr-4 pl-10 text-sm text-[#111315] placeholder:text-[#5E5D58]/70 focus:border-[#111315] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by scan status"
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
          className="min-h-10 rounded-full border border-[#E2DFD3] bg-white px-3.5 text-xs font-bold text-[#111315] focus:border-[#111315] focus:outline-none"
        >
          {SCAN_STATUS_FILTERS.map((item) => (
            <option key={item} value={item}>
              {item === 'ALL' ? 'All Statuses' : item}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by gate"
          value={gateFilter}
          onChange={(event) => {
            setGateFilter(event.target.value);
            setPage(1);
          }}
          className="min-h-10 rounded-full border border-[#E2DFD3] bg-white px-3.5 text-xs font-bold text-[#111315] focus:border-[#111315] focus:outline-none"
        >
          {GATE_FILTERS.map((gate) => (
            <option key={gate} value={gate}>
              {gate === 'ALL' ? 'All Gates' : gate}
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

      {/* White Bento Card with Cream Inner-Scrollable Rows */}
      <div className="rounded-[28px] border border-[#E2DFD3] bg-white p-3.5">
        <div className="inner-scroll h-[38vh] min-h-[220px] max-h-[440px] overflow-y-auto pr-1">
          {logs.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-2xl bg-[#F7F5EE] p-6 text-center text-xs font-medium text-[#5E5D58]">
              {loading ? 'Loading scan logs...' : 'No scan attempts recorded yet.'}
            </div>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => {
                const approved = log.scan_status === 'APPROVED';
                return (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#E2DFD3] bg-[#F7F5EE] px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-mono text-xs font-bold text-[#111315] sm:text-sm">
                          {log.ticket_number || 'UNKNOWN'}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            approved
                              ? 'bg-[#16A34A]/15 text-[#15803D]'
                              : 'bg-[#DC2626]/15 text-[#B91C1C]'
                          }`}
                        >
                          {log.scan_status === 'ALREADY_USED' ? 'DUPLICATE' : log.scan_status}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] font-medium text-[#5E5D58]">
                        {log.scanner_email || 'Staff'} &middot; {log.device_info || 'Device'}
                      </p>
                    </div>

                    <span className="shrink-0 text-[11px] font-semibold text-[#5E5D58]">
                      {new Date(log.scanned_at).toLocaleTimeString()}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[#E2DFD3] pt-3 text-xs font-semibold text-[#5E5D58]">
          <span>
            {page}/{totalPages} &middot; {totalCount} logs
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E2DFD3] bg-[#F7F5EE] px-3 text-xs font-bold text-[#111315] disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E2DFD3] bg-[#F7F5EE] px-3 text-xs font-bold text-[#111315] disabled:opacity-45"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
