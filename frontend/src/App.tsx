import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.js';
import { ThemeProvider } from './context/ThemeContext.js';
import { ProtectedRoute } from './components/layout/ProtectedRoute.js';
import { AdminLayout } from './components/layout/AdminLayout.js';
import { UserRole } from '@smart-queue/shared';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage.js';
import { RegisterPage } from './pages/auth/RegisterPage.js';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage.js';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage.js';
import { AuthCallbackPage } from './pages/auth/AuthCallbackPage.js';

// Admin & Staff Pages
import { DashboardOverviewPage } from './pages/dashboard/DashboardOverviewPage.js';
import { BranchManagementPage } from './pages/branches/BranchManagementPage.js';
import { CounterManagementPage } from './pages/counters/CounterManagementPage.js';
import { StaffManagementPage } from './pages/staff/StaffManagementPage.js';
import { OrganizationManagementPage } from './pages/organizations/OrganizationManagementPage.js';
import { SettingsPage } from './pages/settings/SettingsPage.js';
import { StaffQueuePage } from './pages/staff/StaffQueuePage.js';
import { AdminQueueControlPage } from './pages/admin/AdminQueueControlPage.js';
import { IntelligenceDashboardPage } from './pages/admin/IntelligenceDashboardPage.js';
import { CommunicationDashboardPage } from './pages/admin/CommunicationDashboardPage.js';
import { SuperAdminPlatformPage } from './pages/admin/SuperAdminPlatformPage.js';

// Customer & Public Pages
import { LandingPage } from './pages/LandingPage.js';
import { CustomerDashboardPage } from './pages/customer/CustomerDashboardPage.js';
import { WalkInBookingPage } from './pages/customer/WalkInBookingPage.js';
import { AppointmentBookingPage } from './pages/customer/AppointmentBookingPage.js';
import { LiveTicketPage } from './pages/customer/LiveTicketPage.js';
import { PublicQueueDisplayPage } from './pages/display/PublicQueueDisplayPage.js';

const ALL_STAFF_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.BRANCH_MANAGER,
  UserRole.STAFF,
];

const MANAGER_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.BRANCH_MANAGER,
];

const ADMIN_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
];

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
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />

            {/* Public Digital TV Display (No Auth Required) */}
            <Route path="/display/:branchId" element={<PublicQueueDisplayPage />} />

            {/* Customer Portal Routes */}
            <Route path="/customer" element={<CustomerDashboardPage />} />
            <Route path="/customer/walk-in" element={<WalkInBookingPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/customer/book-appointment" element={<AppointmentBookingPage />} />
            </Route>
            <Route path="/customer/ticket/:id" element={<LiveTicketPage />} />

            {/* Protected Admin & Staff Routes (Customers strictly blocked) */}
            <Route path="/admin" element={<ProtectedRoute allowedRoles={ALL_STAFF_ROLES} />}>
              <Route element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardOverviewPage />} />
                <Route path="staff-queue" element={<StaffQueuePage />} />
                <Route path="counters" element={<CounterManagementPage />} />

                {/* Manager & Admin Routes */}
                <Route element={<ProtectedRoute allowedRoles={MANAGER_ROLES} />}>
                  <Route path="control-room" element={<AdminQueueControlPage />} />
                  <Route path="intelligence" element={<IntelligenceDashboardPage />} />
                  <Route path="communications" element={<CommunicationDashboardPage />} />
                  <Route path="staff" element={<StaffManagementPage />} />
                </Route>

                {/* Admin & Super Admin Routes */}
                <Route element={<ProtectedRoute allowedRoles={ADMIN_ROLES} />}>
                  <Route path="organizations" element={<OrganizationManagementPage />} />
                  <Route path="branches" element={<BranchManagementPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

                {/* Strictly Super Admin Only Routes */}
                <Route element={<ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN]} />}>
                  <Route path="platform" element={<SuperAdminPlatformPage />} />
                </Route>
              </Route>
            </Route>

            {/* Root & Fallback */}
            <Route path="/" element={<LandingPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
