import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Error inesperado en la interfaz.' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error capturado de forma segura para evitar pantalla en blanco
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F9FAFB] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5E7EB] rounded-2xl p-6 text-center space-y-3">
            <h2 className="text-lg font-bold text-[#111827]">Ocurrió un problema inesperado</h2>
            <p className="text-sm text-[#6B7280]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              Recargar IRONCELL
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
