import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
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
          <Loader2 className="h-8 w-8 animate-spin text-[#111315]" />
          <p className="text-xs font-medium text-[#5E5D58]">Verifying staff session...</p>
        </div>
      </section>
    );
  }

  if (!isAuthenticated || !staff) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(staff.role)) {
    return (
      <section className="py-12">
        <Card className="bg-[#F7BCB7]">
          <div className="flex items-center gap-2.5 text-[#111315]">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <CardTitle>Access Restricted</CardTitle>
          </div>
          <CardDescription className="text-[#111315]/80">
            Your account role ({staff.role}) cannot access this screen.
          </CardDescription>
          <div className="mt-5">
            <Button to={staff.role === 'scanner' ? '/scanner' : '/'} variant="primary">
              {staff.role === 'scanner' ? 'Open Gate Scanner' : 'Back to Home'}
            </Button>
          </div>
        </Card>
      </section>
    );
  }

  return children;
}
