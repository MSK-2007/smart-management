import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.js';
import { ThemeProvider } from './context/ThemeContext.js';
import { ProtectedRoute } from './components/layout/ProtectedRoute.js';
import { AdminLayout } from './components/layout/AdminLayout.js';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage.js';
import { RegisterPage } from './pages/auth/RegisterPage.js';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage.js';

// Admin Pages
import { DashboardOverviewPage } from './pages/dashboard/DashboardOverviewPage.js';
import { BranchManagementPage } from './pages/branches/BranchManagementPage.js';
import { CounterManagementPage } from './pages/counters/CounterManagementPage.js';
import { StaffManagementPage } from './pages/staff/StaffManagementPage.js';
import { OrganizationManagementPage } from './pages/organizations/OrganizationManagementPage.js';
import { SettingsPage } from './pages/settings/SettingsPage.js';

// Phase 02 Operational Pages
import { StaffQueuePage } from './pages/staff/StaffQueuePage.js';
import { AdminQueueControlPage } from './pages/admin/AdminQueueControlPage.js';
import { CustomerDashboardPage } from './pages/customer/CustomerDashboardPage.js';
import { WalkInBookingPage } from './pages/customer/WalkInBookingPage.js';
import { AppointmentBookingPage } from './pages/customer/AppointmentBookingPage.js';
import { LiveTicketPage } from './pages/customer/LiveTicketPage.js';
import { PublicQueueDisplayPage } from './pages/display/PublicQueueDisplayPage.js';

// Phase 03 Intelligence & Automation Pages
import { IntelligenceDashboardPage } from './pages/admin/IntelligenceDashboardPage.js';
import { CommunicationDashboardPage } from './pages/admin/CommunicationDashboardPage.js';

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Public Digital TV Display (No Auth Required) */}
            <Route path="/display/:branchId" element={<PublicQueueDisplayPage />} />

            {/* Customer Portal Routes */}
            <Route path="/customer" element={<CustomerDashboardPage />} />
            <Route path="/customer/walk-in" element={<WalkInBookingPage />} />
            <Route path="/customer/book-appointment" element={<AppointmentBookingPage />} />
            <Route path="/customer/ticket/:id" element={<LiveTicketPage />} />

            {/* Protected Admin & Staff Routes */}
            <Route path="/admin" element={<ProtectedRoute />}>
              <Route element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardOverviewPage />} />
                <Route path="staff-queue" element={<StaffQueuePage />} />
                <Route path="control-room" element={<AdminQueueControlPage />} />
                <Route path="intelligence" element={<IntelligenceDashboardPage />} />
                <Route path="communications" element={<CommunicationDashboardPage />} />
                <Route path="branches" element={<BranchManagementPage />} />
                <Route path="counters" element={<CounterManagementPage />} />
                <Route path="staff" element={<StaffManagementPage />} />
                <Route path="organizations" element={<OrganizationManagementPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            {/* Root & Fallback */}
            <Route path="/" element={<Navigate to="/customer" replace />} />
            <Route path="*" element={<Navigate to="/customer" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
