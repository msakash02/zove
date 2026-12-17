import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Database, RefreshCw, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { checkSupabaseConnection, isSupabaseConfigured } from '@/services/supabase';

/**
 * Phase 1 Staff Portal & Supabase Connection Diagnostic View.
 * Staff Authentication and Protected Routes are implemented in Phase 2.
 */
export function StaffSetupPage() {
  const [status, setStatus] = useState({
    loading: true,
    ok: false,
    state: 'checking',
    message: 'Checking Supabase configuration...',
  });

  const runCheck = async () => {
    setStatus({
      loading: true,
      ok: false,
      state: 'checking',
      message: 'Checking Supabase connection...',
    });

    const result = await checkSupabaseConnection();
    setStatus({
      loading: false,
      ok: result.ok,
      state: result.status,
      message: result.message,
    });
  };

  useEffect(() => {
    let active = true;
    checkSupabaseConnection().then((result) => {
      if (!active) return;
      setStatus({
        loading: false,
        ok: result.ok,
        state: result.status,
        message: result.message,
      });
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="py-12 sm:py-16">
      <Container className="max-w-2xl">
        <div className="mb-6">
          <Button to="/" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Event Home
          </Button>
        </div>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge tone={status.ok ? 'approved' : 'gold'}>
              <Database className="h-3.5 w-3.5" />
              Phase 1: Supabase Connection
            </Badge>

            {status.ok ? (
              <Badge tone="approved">Connected</Badge>
            ) : (
              <Badge tone="duplicate">
                {isSupabaseConfigured ? 'Connection Issue' : 'Not Configured'}
              </Badge>
            )}
          </div>

          <CardTitle className="mt-4 text-xl sm:text-2xl">
            Staff &amp; Scanner Portal Setup
          </CardTitle>
          <CardDescription>
            Staff email/password authentication, role-based access control, and protected Admin /
            Scanner routes will be enabled in Phase 2 after applying the Supabase SQL migrations.
          </CardDescription>

          <div
            className={`mt-6 rounded-xl border p-4 ${
              status.ok
                ? 'border-green-500/40 bg-green-600/10'
                : 'border-red-500/40 bg-red-600/10'
            }`}
          >
            <div className="flex items-start gap-3">
              {status.ok ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-400" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              )}
              <div className="text-sm">
                <p className="font-semibold text-white">
                  {status.loading
                    ? 'Verifying connection...'
                    : status.ok
                      ? 'Supabase Connected'
                      : 'Supabase Setup Required'}
                </p>
                <p className="mt-1 break-words text-[#A6A6A6]">{status.message}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              variant="primary"
              onClick={runCheck}
              disabled={status.loading}
              className="w-full sm:w-auto"
            >
              <RefreshCw className={`h-4 w-4 ${status.loading ? 'animate-spin' : ''}`} />
              Re-test Connection
            </Button>
          </div>

          <div className="mt-6 rounded-xl border border-[#434240] bg-[#0C1015] p-4 text-xs leading-relaxed text-[#A6A6A6]">
            <p className="font-semibold text-white">Environment Setup (.env)</p>
            <p className="mt-1">
              Copy <code className="text-white">.env.example</code> to{' '}
              <code className="text-white">.env</code> and set{' '}
              <code className="text-white">VITE_SUPABASE_URL</code> and{' '}
              <code className="text-white">VITE_SUPABASE_ANON_KEY</code> (never use the
              service-role key in frontend code).
            </p>
          </div>
        </Card>
      </Container>
    </section>
  );
}
