import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import logoUrl from '@/assets/logo.svg';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured, supabaseConfigError } from '@/services/supabase';
import { EVENT_INFO } from '@/utils/eventConfig';

/**
 * Editorial Warm Cream + Pastel Bento Hero & Staff Login screen (/).
 */
export function LoginPage() {
  const { isAuthenticated, isAdmin, loading, authError, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!loading && isAuthenticated) {
    const defaultTarget = isAdmin ? '/admin' : '/scanner';
    const requested = location.state?.from?.pathname;
    const redirectTo =
      requested && requested !== '/' && requested !== '/login' ? requested : defaultTarget;
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSubmitting(true);

    try {
      const { staff } = await signIn({ email, password });
      const fallbackPath = staff.role === 'admin' ? '/admin' : '/scanner';
      const requested = location.state?.from?.pathname;
      const nextPath =
        requested && requested !== '/' && requested !== '/login' ? requested : fallbackPath;
      navigate(nextPath, { replace: true });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to sign in. Check credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const displayedError =
    errorMessage || authError || (!isSupabaseConfigured ? supabaseConfigError : '');

  return (
    <section className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#F7F5EE] px-5 py-8">
      {/* Top Event Pills & Editorial Headline */}
      <div className="space-y-5 pt-1">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E2DFD3] bg-white px-3 py-1.5">
            <img src={logoUrl} alt="ECLIPSE 2027" className="h-5 w-5 rounded-full" />
            <span className="text-[11px] font-bold tracking-wider text-[#111315] uppercase">
              ECLIPSE 2027
            </span>
          </div>
          <span className="rounded-full bg-[#C4CF94] px-3 py-1.5 text-[11px] font-semibold text-[#111315]">
            Dec 31 &bull; 8 PM
          </span>
        </div>

        <div>
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-tight text-[#111315]">
            ECLIPSE 2027
            <span className="block font-normal italic text-[#111315]">
              just for your gate
            </span>
          </h1>
          <p className="mt-2.5 text-xs font-medium text-[#5E5D58]">
            {EVENT_INFO.venueName} &middot; {EVENT_INFO.capacity}
          </p>
        </div>

        {/* Decorative Pastel Bento Tags (Reference Screen 2 Inspired) */}
        <div className="flex items-center gap-2.5 pt-1">
          <span className="-rotate-2 rounded-2xl bg-[#F5CBE4] px-3.5 py-2 text-xs font-bold text-[#111315]">
            500 Passes
          </span>
          <span className="rotate-2 rounded-2xl bg-[#F6DC74] px-3.5 py-2 text-xs font-bold text-[#111315]">
            QR Entry
          </span>
          <span className="-rotate-1 rounded-2xl bg-[#D8D4FA] px-3.5 py-2 text-xs font-bold text-[#111315]">
            Live Logs
          </span>
        </div>
      </div>

      {/* Crisp White Sign-In Card */}
      <div className="my-5 rounded-[28px] border border-[#E2DFD3] bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-[#111315]">Staff Sign In</h2>
        <p className="mt-1 text-xs text-[#5E5D58]">
          Enter your admin or gate scanner credentials.
        </p>

        {displayedError ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-500/30 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
          >
            {displayedError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="staff-email" className="sr-only">
              Staff Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#5E5D58]" />
              <input
                id="staff-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Staff email"
                className="min-h-12 w-full rounded-2xl border border-[#E2DFD3] bg-[#F7F5EE] py-3 pr-4 pl-11 text-sm text-[#111315] placeholder:text-[#5E5D58]/70 focus:border-[#111315] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="staff-password" className="sr-only">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#5E5D58]" />
              <input
                id="staff-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                className="min-h-12 w-full rounded-2xl border border-[#E2DFD3] bg-[#F7F5EE] py-3 pr-11 pl-11 text-sm text-[#111315] placeholder:text-[#5E5D58]/70 focus:border-[#111315] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#5E5D58] hover:text-[#111315]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={submitting || !isSupabaseConfigured}
            className="mt-2 w-full"
          >
            <span>{submitting ? 'Signing In...' : 'Start'}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      </div>

      <p className="text-center text-[11px] font-medium text-[#5E5D58]">
        Authorized personnel only &bull; Single-use QR entry
      </p>
    </section>
  );
}
