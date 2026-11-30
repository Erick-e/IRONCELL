import { AlertTriangle, ArrowRight, Plus, TrendingUp } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../lib/format';
import type { DashboardSummary, Product } from '../types/database';

interface DashboardViewProps {
  summary: DashboardSummary;
  busyProductId: string | null;
  onQuickRestock: (product: Product, delta: number) => void;
  onGoInventory: () => void;
  onGoSales: () => void;
}

export function DashboardView({
  summary,
  busyProductId,
  onQuickRestock,
  onGoInventory,
  onGoSales,
}: DashboardViewProps) {
  const kpis = [
    {
      title: 'Ventas del Día',
      value: formatCurrency(summary.ventasDia),
      subtitle: `${summary.ticketsHoy} ticket(s) cobrado(s) hoy`,
      accent: 'text-[#111827]',
      badge: null,
    },
    {
      title: 'Ventas del Mes',
      value: formatCurrency(summary.ventasMes),
      subtitle: 'Ingresos acumulados del mes actual',
      accent: 'text-[#111827]',
      badge: null,
    },
    {
      title: 'Ganancia Neta del Día',
      value: formatCurrency(summary.gananciaDia),
      subtitle: 'Precio de venta − Costo c/IVA',
      accent: 'text-[#059669]',
      badge: 'NETO',
    },
    {
      title: 'Ganancia Neta del Mes',
      value: formatCurrency(summary.gananciaMes),
      subtitle: 'Utilidad acumulada del mes actual',
      accent: 'text-[#059669]',
      badge: 'NETO',
    },
    {
      title: 'Valor del Inventario',
      value: formatCurrency(summary.valorInventarioCosto),
      subtitle: `Valor venta: ${formatCurrency(summary.valorInventarioVenta)} · ${summary.totalUnidades} pzas`,
      accent: 'text-[#2563EB]',
      badge: `${summary.totalProductos} prod.`,
    },
    {
      title: 'Alertas de Stock',
      value: String(summary.alertasStock.length),
      subtitle:
        summary.alertasStock.length > 0
          ? 'Accesorios con stock bajo o agotado'
          : 'Todo el catálogo con stock saludable',
      accent: summary.alertasStock.length > 0 ? 'text-[#D97706]' : 'text-[#059669]',
      badge: summary.alertasStock.length > 0 ? 'REVISAR' : 'OK',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#111827]">
            Resumen de Ventas y Ganancias
          </h1>
          <p className="text-sm text-[#6B7280]">
            Sincronizado en tiempo real con la base PostgreSQL de IRONCELL
          </p>
        </div>
      </div>

      {/* Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((card) => (
          <div
            key={card.title}
            className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                {card.title}
              </span>
              {card.badge && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#059669]">
                  {card.badge}
                </span>
              )}
            </div>
            <div className={`text-2xl sm:text-3xl font-bold tracking-tight ${card.accent}`}>
              {card.value}
            </div>
            <p className="text-xs text-[#6B7280] mt-1.5">{card.subtitle}</p>
          </div>
        ))}
      </div>

      {/* Alertas de Stock + Últimas Ventas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Alertas de Stock */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D97706]" />
              <h2 className="text-base font-bold text-[#111827]">
                Alertas de Stock ({summary.alertasStock.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={onGoInventory}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
            >
              <span>Ver inventario</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#E5E7EB]">
            {summary.alertasStock.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6B7280]">
                No hay accesorios por debajo del stock mínimo.
              </div>
            ) : (
              summary.alertasStock.slice(0, 8).map((prod) => {
                const isOut = prod.stock <= 0;
                const busy = busyProductId === prod.uuid;
                return (
                  <div
                    key={prod.uuid}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111827] truncate">
                        {prod.nombre}
                      </p>
                      <p className="text-xs text-[#6B7280]">
                        {prod.codigo} · {prod.categoria} · Mín: {prod.stock_minimo}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          isOut
                            ? 'bg-red-50 text-[#DC2626] border border-red-200'
                            : 'bg-amber-50 text-[#D97706] border border-amber-200'
                        }`}
                      >
                        {isOut ? 'Agotado (0)' : `Stock: ${prod.stock}`}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onQuickRestock(prod, 1)}
                        className="h-9 px-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#EFF6FF] text-[#2563EB] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="Sumar 1 unidad rápidamente"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>1</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Últimas Ventas */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#059669]" />
              <h2 className="text-base font-bold text-[#111827]">Últimas Ventas</h2>
            </div>
            <button
              type="button"
              onClick={onGoSales}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
            >
              <span>Ver historial</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#E5E7EB]">
            {summary.ultimasVentas.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6B7280]">
                Aún no hay ventas sincronizadas.
              </div>
            ) : (
              summary.ultimasVentas.map((sale) => (
                <div
                  key={sale.uuid}
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">
                      {sale.folio}
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      {formatDateTime(sale.fecha)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#111827]">
                      {formatCurrency(sale.total)}
                    </p>
                    <p className="text-xs font-semibold text-[#059669]">
                      +{formatCurrency(sale.ganancia_neta)} ganancia
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
