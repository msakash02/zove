import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Ban,
  CheckCircle2,
  History,
  ListChecks,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  TicketCheck,
  TicketPlus,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useAuth } from '@/hooks/useAuth';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { fetchScanLogsPage } from '@/services/scanHistoryService';

/**
 * Live Admin Dashboard showing real-time Supabase ticket & scan statistics.
 */
export function AdminDashboardPage() {
  const { staff, signOut } = useAuth();
  const { stats, loading, refreshing, error, realtimeStatus, refresh } =
    useDashboardStats('NY27');
  const [recentScans, setRecentScans] = useState([]);

  useEffect(() => {
    let active = true;
    fetchScanLogsPage({ page: 1, pageSize: 5 })
      .then((res) => {
        if (active) setRecentScans(res.logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [stats?.total_scan_events]);

  const maxTickets = stats?.event?.max_tickets ?? 500;
  const totalGenerated = stats?.total_generated ?? 0;
  const progressPct = Math.min(Math.round((totalGenerated / maxTickets) * 100), 100);

  const statCards = [
    {
      label: 'Total Tickets Generated',
      value: stats ? `${stats.total_generated} / ${maxTickets}` : '—',
      icon: Ticket,
      tone: 'text-[#D4AF37]',
    },
    {
      label: 'Total Tickets Used',
      value: stats ? stats.total_used : '—',
      icon: TicketCheck,
      tone: 'text-green-400',
    },
    {
      label: 'Total Tickets Unused',
      value: stats ? stats.total_unused : '—',
      icon: TicketPlus,
      tone: 'text-white',
    },
    {
      label: 'Total Cancelled Tickets',
      value: stats ? stats.total_cancelled : '—',
      icon: Ban,
      tone: 'text-[#A6A6A6]',
    },
    {
      label: 'Successful Entries',
      value: stats ? stats.total_successful_entries : '—',
      icon: CheckCircle2,
      tone: 'text-green-400',
    },
    {
      label: 'Duplicate Scan Attempts',
      value: stats ? stats.total_duplicate_attempts : '—',
      icon: ShieldAlert,
      tone: 'text-red-400',
    },
  ];

  return (
    <section className="py-8 sm:py-12">
      <Container>
        {/* Header Bar */}
        <div className="flex flex-col gap-4 border-b border-[#434240] pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="gold">
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Dashboard
              </Badge>
              <Badge tone={realtimeStatus === 'live' ? 'approved' : 'neutral'}>
                <Activity className="h-3.5 w-3.5" />
                {realtimeStatus === 'live' ? 'Live Sync' : 'Manual Sync'}
              </Badge>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {stats?.event?.name || 'Midnight Gold NYE 2027'}
            </h1>
            <p className="mt-1 text-sm text-[#A6A6A6]">
              Signed in as <span className="text-white">{staff?.full_name}</span> ({staff?.email})
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button to="/admin/generate" variant="primary" size="sm">
              <TicketPlus className="h-4 w-4" />
              Generate &amp; PDF
            </Button>
            <Button to="/admin/tickets" variant="secondary" size="sm">
              <ListChecks className="h-4 w-4 text-[#D4AF37]" />
              Tickets
            </Button>
            <Button to="/admin/scans" variant="secondary" size="sm">
              <History className="h-4 w-4 text-[#D4AF37]" />
              Scan History
            </Button>
            <Button to="/scanner" variant="secondary" size="sm">
              <QrCode className="h-4 w-4 text-[#D4AF37]" />
              Scanner
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={refreshing}
              aria-label="Refresh statistics"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-500/40 bg-red-600/15 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        ) : null}

        {/* 6 Required Live Statistics Cards (#202020) */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {statCards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.label} className="p-4 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A6A6A6] sm:text-sm">
                    {item.label}
                  </span>
                  <Icon className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${item.tone}`} />
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {loading && !stats ? '...' : item.value}
                </p>
              </Card>
            );
          })}
        </div>

        {/* Capacity Progress & Category Breakdown */}
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>500-Ticket Issuance Progress</CardTitle>
              <span className="text-sm font-semibold text-[#D4AF37]">{progressPct}%</span>
            </div>
            <CardDescription>
              Unique passes assigned from NY27-0001 through NY27-0500.
            </CardDescription>

            <div className="mt-4 h-3 w-full overflow-hidden rounded-full border border-[#434240] bg-[#0C1015]">
              <div
                className="h-full bg-[#D4AF37] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A6A6A6]">
              <span>Generated: {totalGenerated}</span>
              <span>Remaining capacity: {stats?.remaining_capacity ?? maxTickets}</span>
            </div>

            <div className="mt-5 space-y-2.5">
              {['General Admission', 'VIP Gold Lounge', 'Couple & Table Pass'].map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between rounded-xl border border-[#434240] bg-[#0C1015] px-4 py-2 text-xs sm:text-sm"
                >
                  <span className="text-[#A6A6A6]">{cat}</span>
                  <span className="font-semibold text-white">
                    {stats?.categories?.[cat] ?? 0}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Recent Gate Activity</CardTitle>
                <CardDescription>Latest approved &amp; blocked scan events.</CardDescription>
              </div>
              <Button to="/admin/scans" variant="ghost" size="sm">
                View All
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>

            {recentScans.length === 0 ? (
              <div className="mt-5 rounded-xl border border-[#434240] bg-[#0C1015] p-6 text-center text-xs text-[#A6A6A6]">
                No gate scans recorded yet.
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {recentScans.map((log) => {
                  const approved = log.scan_status === 'APPROVED';
                  return (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#434240] bg-[#0C1015] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-white">
                          {log.ticket_number || 'UNKNOWN'}
                        </span>
                        <Badge tone={approved ? 'approved' : 'duplicate'}>
                          {log.scan_status}
                        </Badge>
                        <span className="text-[#A6A6A6]">{log.gate_id}</span>
                      </div>
                      <span className="text-[#A6A6A6]">
                        {new Date(log.scanned_at).toLocaleTimeString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </Container>
    </section>
  );
}
