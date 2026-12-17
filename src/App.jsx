import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SiteProvider } from './context/SiteContext';
import { SocketProvider } from './context/SocketContext';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { CrowdEntriesPage } from './pages/CrowdEntriesPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SiteProvider>
          <SocketProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/overview" element={<OverviewPage />} />
                  <Route path="/entries" element={<CrowdEntriesPage />} />
                  <Route path="/" element={<Navigate to="/overview" replace />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/overview" replace />} />
            </Routes>
          </SocketProvider>
        </SiteProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
