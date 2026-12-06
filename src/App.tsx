import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { LoginPage } from '@/pages/LoginPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { ClientsPage } from '@/pages/ClientsPage'
import { ReportsPage } from '@/pages/ReportsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { GoogleCallbackPage } from '@/pages/GoogleCallbackPage'
import { AppHeader, BottomNav, Sidebar } from '@/components/Navigation'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { isSupabaseConfigured } from '@/lib/supabase'

function ProtectedLayout() {
  return (
    <div className="app-shell flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <AppHeader />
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
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 w-full max-w-lg p-8">
          <h1 className="text-xl font-semibold text-gray-900">Configuración incompleta</h1>
          <p className="mt-3 text-sm text-gray-600">
            Faltan VITE_SUPABASE_URL y/o VITE_SUPABASE_ANON_KEY. Configúralas en el entorno del deploy y vuelve a publicar la app.
          </p>
        </div>
      </div>
    )
  }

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
