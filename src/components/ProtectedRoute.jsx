import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useAuth } from '@/hooks/useAuth';

/**
 * Guards routes requiring authenticated, active staff with optional role restrictions.
 */
export function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, staff, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <section className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" />
          <p className="text-sm text-[#A6A6A6]">Verifying staff session...</p>
        </div>
      </section>
    );
  }

  if (!isAuthenticated || !staff) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(staff.role)) {
    return (
      <section className="py-16">
        <Container className="max-w-lg">
          <Card>
            <div className="flex items-center gap-3 text-red-400">
              <ShieldAlert className="h-6 w-6 shrink-0" />
              <CardTitle>Access Restricted</CardTitle>
            </div>
            <CardDescription>
              Your account role (<span className="text-white">{staff.role}</span>) does not
              have permission to open this page.
            </CardDescription>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button to={staff.role === 'scanner' ? '/scanner' : '/'} variant="primary">
                {staff.role === 'scanner' ? 'Go to Gate Scanner' : 'Back to Home'}
              </Button>
            </div>
          </Card>
        </Container>
      </section>
    );
  }

  return children;
}
