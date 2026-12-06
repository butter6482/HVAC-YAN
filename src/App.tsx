import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { ClientsPage } from '@/pages/ClientsPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { GoogleCallbackPage } from '@/pages/GoogleCallbackPage'
import { BottomNav, Sidebar } from '@/components/Navigation'
import { LoadingSpinner } from '@/components/LoadingSpinner'

function ProtectedLayout() {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        <Routes>
          <Route path="/"                        element={<DashboardPage />} />
          <Route path="/clientes"                element={<ClientsPage />} />
          <Route path="/reportes"                element={<ReportsPage />} />
          <Route path="/config"                  element={<SettingsPage />} />
          <Route path="/auth/google/callback"    element={<GoogleCallbackPage />} />
          <Route path="*"                        element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <BottomNav />
    </div>
  )
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingSpinner fullScreen />

  if (!user) return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    </BrowserRouter>
  )

  return (
    <BrowserRouter>
      <ProtectedLayout />
    </BrowserRouter>
  )
}
