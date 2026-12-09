import { Component, type ReactNode } from 'react'

/** A render error must give a recovery path instead of an empty root. */
export class ErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError() { return {failed:true} }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="login-shell flex min-h-screen items-center justify-center p-6">
      <div role="alert" className="max-w-md space-y-4 rounded-2xl border border-gray-100 bg-white p-6">
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">No se pudo abrir esta pantalla</h1>
        <p className="text-sm text-gray-600 dark:text-gray-300">Recarga la aplicación para intentarlo otra vez. Si continúa, contacta al administrador.</p>
        <button onClick={() => location.reload()} className="rounded-xl bg-primary-600 px-5 py-3 text-sm font-semibold text-white">Recargar aplicación</button>
      </div>
    </div>
  }
}
