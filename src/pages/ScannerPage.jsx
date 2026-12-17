import { useCallback, useEffect, useState } from 'react';
import { LayoutDashboard, LogOut, MapPin, ShieldCheck } from 'lucide-react';
import { QrScannerView } from '@/components/QrScannerView';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useAuth } from '@/hooks/useAuth';
import { fetchMyRecentScans } from '@/services/scannerService';

const GATE_OPTIONS = ['GATE-A', 'GATE-B', 'VIP-GATE', 'ADMIN-DESK'];

/**
 * Mobile-first Gate QR Scanner Page protected for authorized scanner & admin staff.
 */
export function ScannerPage() {
  const { staff, isAdmin, signOut } = useAuth();
  const staffId = staff?.id;
  const [gateId, setGateId] = useState(staff?.gate_id || 'GATE-A');
  const [recentScans, setRecentScans] = useState([]);

  const loadRecent = useCallback(async () => {
    if (!staffId) return;
    try {
      const rows = await fetchMyRecentScans(staffId, 6);
      setRecentScans(rows);
    } catch {
      // Keep scanner responsive even if recent-log refresh fails
    }
  }, [staffId]);

  useEffect(() => {
    if (!staffId) return undefined;
    let active = true;

    fetchMyRecentScans(staffId, 6)
      .then((rows) => {
        if (active) setRecentScans(rows);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [staffId]);

  return (
    <section className="py-5 sm:py-8">
      <Container className="max-w-xl">
        {/* Compact Staff & Gate Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Badge tone="approved">
              <ShieldCheck className="h-3.5 w-3.5" />
              {staff?.role?.toUpperCase()}
            </Badge>
            <span className="text-xs text-[#A6A6A6]">{staff?.full_name}</span>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin ? (
              <Button to="/admin" variant="secondary" size="sm">
                <LayoutDashboard className="h-4 w-4 text-[#D4AF37]" />
                Admin
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>

        {/* Main Scanner Card */}
        <Card className="p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-xl">Gate QR Entry Scanner</CardTitle>
              <CardDescription className="mt-1">
                Point rear camera at guest pass QR code.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[#D4AF37]" />
              <select
                aria-label="Select entry gate"
                value={gateId}
                onChange={(event) => setGateId(event.target.value)}
                className="min-h-10 rounded-xl border border-[#434240] bg-[#0C1015] px-3 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none"
              >
                {GATE_OPTIONS.map((gate) => (
                  <option key={gate} value={gate}>
                    {gate}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <QrScannerView gateId={gateId} onScanComplete={loadRecent} />
        </Card>

        {/* Recent Gate Scans Feed */}
        <Card className="mt-4 p-4 sm:p-5">
          <CardTitle className="text-base">My Recent Scans</CardTitle>
          {recentScans.length === 0 ? (
            <p className="mt-2 text-xs text-[#A6A6A6]">No scans recorded on this account yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {recentScans.map((log) => {
                const approved = log.scan_status === 'APPROVED';
                return (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#434240] bg-[#0C1015] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          approved ? 'bg-green-500' : 'bg-red-500'
                        }`}
                      />
                      <span className="font-mono font-semibold text-white">
                        {log.ticket_number || 'UNKNOWN'}
                      </span>
                      <span className="text-[#A6A6A6]">({log.scan_status})</span>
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
      </Container>
    </section>
  );
}
