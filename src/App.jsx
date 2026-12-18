import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { MainLayout } from '@/layouts/MainLayout';
import { AdminDashboardPage } from '@/pages/AdminDashboardPage';
import { LoginPage } from '@/pages/LoginPage';
import { ScanHistoryPage } from '@/pages/ScanHistoryPage';
import { ScannerPage } from '@/pages/ScannerPage';
import { TicketManagementPage } from '@/pages/TicketManagementPage';

/**
 * Application router with instant synchronous tab transitions for smooth dock animations.
 */
export function App() {
  return (
    <BrowserRouter>
      <MainLayout>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin', 'scanner']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="/admin/generate" element={<Navigate to="/admin" replace />} />
          <Route
            path="/admin/tickets"
            element={
              <ProtectedRoute allowedRoles={['admin', 'scanner']}>
                <TicketManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/scans"
            element={
              <ProtectedRoute allowedRoles={['admin', 'scanner']}>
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
      </MainLayout>
    </BrowserRouter>
  );
}

export default App;
