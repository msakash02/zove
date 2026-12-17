import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import {
  downloadScanLogsCsv,
  fetchScanLogsForExport,
  fetchScanLogsPage,
  SCAN_STATUS_FILTERS,
} from '@/services/scanHistoryService';
import { supabase } from '@/services/supabase';

const PAGE_SIZE = 25;
const GATE_FILTERS = ['ALL', 'GATE-A', 'GATE-B', 'VIP-GATE', 'ADMIN-DESK'];

/**
 * Admin Scan History Page: view all approved entries & duplicate/rejected scan attempts.
 */
export function ScanHistoryPage() {
  const [logs, setLogs] = useState([]);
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

  const reloadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchScanLogsPage({
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter,
        gateId: gateFilter,
        search: searchQuery,
      });
      setLogs(res.logs);
      setTotalCount(res.count);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scan logs.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, gateFilter, searchQuery]);

  useEffect(() => {
    let active = true;

    const loadQuietly = () => {
      fetchScanLogsPage({
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter,
        gateId: gateFilter,
        search: searchQuery,
      })
        .then((res) => {
          if (!active) return;
          setLogs(res.logs);
          setTotalCount(res.count);
          setError('');
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Unable to load scan logs.');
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
            disabled={exporting}
            onClick={handleExportCsv}
          >
            <FileSpreadsheet className="h-4 w-4" />
            {exporting ? 'Exporting CSV...' : 'Export Scan Logs CSV'}
          </Button>
        </div>

        <Card>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="approved">
                  <Activity className="h-3.5 w-3.5" />
                  Live Audit Trail
                </Badge>
                <Badge tone="neutral">{totalCount} record(s)</Badge>
              </div>
              <CardTitle className="mt-3 text-xl sm:text-2xl">Scan History</CardTitle>
              <CardDescription>
                Every approved entry, duplicate attempt, and invalid scan recorded at the gate.
              </CardDescription>
            </div>

            <button
              type="button"
              onClick={() => {
                setStatusFilter((prev) => (prev === 'ALREADY_USED' ? 'ALL' : 'ALREADY_USED'));
                setPage(1);
              }}
              className={`inline-flex min-h-10 items-center gap-2 self-start rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                statusFilter === 'ALREADY_USED'
                  ? 'border-red-400 bg-red-600/20 text-red-300'
                  : 'border-[#434240] bg-[#0C1015] text-[#A6A6A6] hover:text-white'
              }`}
            >
              <ShieldAlert className="h-4 w-4 text-red-400" />
              Duplicates Only
            </button>
          </div>

          {/* Search & Filters */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A6A6A6]" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search ticket number, staff email, or gate"
                aria-label="Search scan logs"
                className="min-h-11 w-full rounded-xl border border-[#434240] bg-[#0C1015] py-2 pr-4 pl-10 text-sm text-white placeholder:text-[#A6A6A6]/60 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by scan status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className="min-h-11 rounded-xl border border-[#434240] bg-[#0C1015] px-3 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none"
            >
              {SCAN_STATUS_FILTERS.map((item) => (
                <option key={item} value={item}>
                  Status: {item}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <select
                aria-label="Filter by gate"
                value={gateFilter}
                onChange={(event) => {
                  setGateFilter(event.target.value);
                  setPage(1);
                }}
                className="min-h-11 flex-1 rounded-xl border border-[#434240] bg-[#0C1015] px-3 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none"
              >
                {GATE_FILTERS.map((gate) => (
                  <option key={gate} value={gate}>
                    Gate: {gate}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={reloadLogs}
                disabled={loading}
                aria-label="Refresh scan logs"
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

          {logs.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#434240] bg-[#0C1015] p-8 text-center">
              <p className="text-sm font-medium text-white">
                {loading ? 'Loading scan history...' : 'No scan attempts recorded yet.'}
              </p>
              <p className="mt-1 text-xs text-[#A6A6A6]">
                Gate scans appear here automatically in real time.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              {logs.map((log) => {
                const isApproved = log.scan_status === 'APPROVED';
                return (
                  <div
                    key={log.id}
                    className="flex flex-col gap-2 rounded-xl border border-[#434240] bg-[#0C1015] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-white">
                          {log.ticket_number || 'UNKNOWN'}
                        </span>
                        <Badge tone={isApproved ? 'approved' : 'duplicate'}>
                          {log.scan_status}
                        </Badge>
                        <Badge tone="neutral">{log.gate_id}</Badge>
                      </div>
                      <p className="mt-1.5 text-xs text-[#A6A6A6]">
                        {log.message || 'Scan processed'} &bull;{' '}
                        {log.device_info || 'Unknown Device'} ({log.scanner_email || 'Staff'})
                      </p>
                    </div>

                    <div className="text-xs font-medium text-[#A6A6A6] sm:text-right">
                      {new Date(log.scanned_at).toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {logs.length > 0 ? (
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
    </section>
  );
}
