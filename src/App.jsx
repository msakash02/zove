import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { MainLayout } from '@/layouts/MainLayout';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';

const AdminDashboardPage = lazy(() =>
  import('@/pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const TicketGenerationPage = lazy(() =>
  import('@/pages/TicketGenerationPage').then((m) => ({ default: m.TicketGenerationPage }))
);
const TicketManagementPage = lazy(() =>
  import('@/pages/TicketManagementPage').then((m) => ({ default: m.TicketManagementPage }))
);
const ScanHistoryPage = lazy(() =>
  import('@/pages/ScanHistoryPage').then((m) => ({ default: m.ScanHistoryPage }))
);
const ScannerPage = lazy(() =>
  import('@/pages/ScannerPage').then((m) => ({ default: m.ScannerPage }))
);
const StaffSetupPage = lazy(() =>
  import('@/pages/StaffSetupPage').then((m) => ({ default: m.StaffSetupPage }))
);

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Loader2 className="h-7 w-7 animate-spin text-[#D4AF37]" />
    </div>
  );
}

/**
 * Application router with lazy-loaded heavy routes for fast mobile startup.
 */
export function App() {
  return (
    <BrowserRouter>
      <MainLayout>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/staff" element={<StaffSetupPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/generate"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <TicketGenerationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/tickets"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <TicketManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/scans"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <ScanHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/scanner"
              element={
                <ProtectedRoute allowedRoles={['admin', 'scanner']}>
                  <ScannerPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </MainLayout>
    </BrowserRouter>
  );
}

export default App;
