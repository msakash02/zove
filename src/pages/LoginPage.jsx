import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured, supabaseConfigError } from '@/services/supabase';

/**
 * Staff & Admin email/password login page. Public registration is disabled.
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
    const redirectTo = location.state?.from?.pathname || defaultTarget;
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSubmitting(true);

    try {
      const { staff } = await signIn({ email, password });
      const fallbackPath = staff.role === 'admin' ? '/admin' : '/scanner';
      const nextPath = location.state?.from?.pathname || fallbackPath;
      navigate(nextPath, { replace: true });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to sign in. Check credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const displayedError = errorMessage || authError || (!isSupabaseConfigured ? supabaseConfigError : '');

  return (
    <section className="py-12 sm:py-20">
      <Container className="max-w-md">
        <Card>
          <Badge tone="gold">
            <ShieldCheck className="h-3.5 w-3.5" />
            Authorized Staff Only
          </Badge>

          <CardTitle className="mt-4 text-2xl">Staff &amp; Admin Sign In</CardTitle>
          <CardDescription>
            Sign in with your assigned Supabase staff account. Public registration is disabled.
          </CardDescription>

          {displayedError ? (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-500/40 bg-red-600/15 px-4 py-3 text-sm text-red-300"
            >
              {displayedError}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="staff-email" className="block text-xs font-semibold text-[#A6A6A6] uppercase">
                Staff Email
              </label>
              <div className="relative mt-2">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A6A6A6]" />
                <input
                  id="staff-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="staff@example.com"
                  className="min-h-11 w-full rounded-xl border border-[#434240] bg-[#0C1015] py-2.5 pr-4 pl-10 text-sm text-white placeholder:text-[#A6A6A6]/60 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="staff-password" className="block text-xs font-semibold text-[#A6A6A6] uppercase">
                Password
              </label>
              <div className="relative mt-2">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A6A6A6]" />
                <input
                  id="staff-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="min-h-11 w-full rounded-xl border border-[#434240] bg-[#0C1015] py-2.5 pr-11 pl-10 text-sm text-white placeholder:text-[#A6A6A6]/60 focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#A6A6A6] hover:text-white"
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
              {submitting ? 'Signing In...' : 'Sign In'}
            </Button>
          </form>
        </Card>
      </Container>
    </section>
  );
}
