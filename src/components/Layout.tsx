import type { ReactNode } from 'react';
import {
  BarChart3,
  History,
  LogOut,
  Package,
  ShoppingBag,
  Wallet,
} from 'lucide-react';

export type WebTab = 'dashboard' | 'pos' | 'inventory' | 'cash' | 'sales';

interface LayoutProps {
  activeTab: WebTab;
  onChangeTab: (tab: WebTab) => void;
  userEmail: string;
  realtimeConnected: boolean;
  syncing: boolean;
  onLogout: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { key: WebTab; label: string; shortLabel: string; icon: typeof BarChart3 }[] = [
  { key: 'dashboard', label: 'Resumen', shortLabel: 'Resumen', icon: BarChart3 },
  { key: 'pos', label: 'Registrar Venta', shortLabel: 'Vender', icon: ShoppingBag },
  { key: 'inventory', label: 'Inventario', shortLabel: 'Stock', icon: Package },
  { key: 'cash', label: 'Corte de Caja', shortLabel: 'Caja', icon: Wallet },
  { key: 'sales', label: 'Historial y Respaldos', shortLabel: 'Historial', icon: History },
];

export function Layout({
  activeTab,
  onChangeTab,
  userEmail,
  realtimeConnected,
  syncing,
  onLogout,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-dvh bg-[#F9FAFB] text-[#111827] flex flex-col">
      {/* Barra superior fija */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./ironcell-logo.png"
              alt="IRONCELL"
              className="w-9 h-9 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
            />
            <span className="text-lg font-bold tracking-tight text-[#111827] shrink-0">
              IRONCELL
            </span>

            {/* Navegación Escritorio */}
            <nav className="hidden md:flex items-center gap-1 ml-3" aria-label="Navegación principal">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onChangeTab(key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs lg:text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Indicador automático en vivo (Supabase Realtime) */}
            <span
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-semibold border ${
                realtimeConnected
                  ? 'bg-[#ECFDF5] text-[#059669] border-emerald-200'
                  : 'bg-amber-50 text-[#D97706] border-amber-200'
              }`}
              title="Los cambios se sincronizan automáticamente en tiempo real"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  realtimeConnected
                    ? syncing
                      ? 'bg-[#2563EB] animate-pulse'
                      : 'bg-[#059669]'
                    : 'bg-[#D97706] animate-pulse'
                }`}
              />
              <span>{realtimeConnected ? (syncing ? 'Sincronizando' : 'En vivo') : 'Conectando'}</span>
            </span>

            <span className="hidden xl:inline text-xs text-[#6B7280] max-w-40 truncate">
              {userEmail}
            </span>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-[#E5E7EB] bg-white hover:bg-red-50 text-xs sm:text-sm font-semibold text-[#DC2626] transition-colors cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8">
        {children}
      </main>

      {/* Barra inferior táctil en celular (5 pestañas) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E5E7EB] pb-safe"
        aria-label="Navegación móvil"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map(({ key, shortLabel, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeTab(key)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#2563EB]' : 'text-[#6B7280]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
