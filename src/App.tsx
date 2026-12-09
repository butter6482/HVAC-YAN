import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { ClientsPage } from '@/pages/ClientsPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { AgendaPage } from '@/pages/AgendaPage'
import { GoogleCallbackPage } from '@/pages/GoogleCallbackPage'
import { AppHeader, BottomNav, Sidebar } from '@/components/Navigation'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { isSupabaseConfigured } from '@/lib/supabase'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { AiChat } from '@/components/AiChat'
import { GlobalThemeSelect } from '@/components/GlobalThemeSelect'
import { AiChatProvider } from '@/components/AiChatContext'
import { AmbientBackground } from '@/components/AmbientBackground'

function ProtectedLayout() {
  return (
    <AiChatProvider>
    <div className="app-shell flex min-h-screen">
      {/* Always mounted — never inside a display:none container */}
      <GlobalThemeSelect />
      <AmbientBackground />
      <Sidebar />
      <main className="relative min-w-0 flex-1">
        <AppHeader />
        <Routes>
          <Route path="/"                        element={<DashboardPage />} />
          <Route path="/agenda"                  element={<AgendaPage />} />
          <Route path="/clientes"                element={<ClientsPage />} />
          <Route path="/reportes"                element={<ReportsPage />} />
          <Route path="/config"                  element={<SettingsPage />} />
          <Route path="/reset-password"          element={<ResetPasswordPage />} />
          <Route path="/auth/google/callback"    element={<GoogleCallbackPage />} />
          <Route path="*"                        element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <BottomNav />
      <AiChat />
    </div>
    </AiChatProvider>
  )
}

function AuthenticatedApp() {
  const { user, loading } = useAuth()
  if (loading) return <LoadingSpinner fullScreen />
  return <BrowserRouter>{user ? <ProtectedLayout /> : <Routes><Route path="*" element={<LoginPage />} /></Routes>}</BrowserRouter>
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 w-full max-w-lg p-8">
          <h1 className="text-xl font-semibold text-gray-900">Configuración incompleta</h1>
          <p className="mt-3 text-sm text-gray-600">
            No se puede iniciar la aplicación porque su configuración está incompleta. Contacta al administrador.
          </p>
        </div>
      </div>
    )
  }

  return <AuthenticatedApp />
}
