import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ReceiptText } from 'lucide-react';
import {
  daysAgoLocalKey,
  formatCurrency,
  formatDateTime,
  monthStartLocalKey,
  round2,
  todayLocalKey,
  toLocalDateKey,
} from '../lib/format';
import type { SaleWithDetails } from '../types/database';

interface SalesHistoryViewProps {
  sales: SaleWithDetails[];
}

export function SalesHistoryView({ sales }: SalesHistoryViewProps) {
  const [dateFrom, setDateFrom] = useState(monthStartLocalKey());
  const [dateTo, setDateTo] = useState(todayLocalKey());
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      const day = toLocalDateKey(s.fecha);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      return true;
    });
  }, [sales, dateFrom, dateTo]);

  const totals = useMemo(() => {
    let totalVendido = 0;
    let totalGanancia = 0;
    for (const s of filteredSales) {
      totalVendido += s.total;
      totalGanancia += s.ganancia_neta;
    }
    return {
      tickets: filteredSales.length,
      totalVendido: round2(totalVendido),
      totalGanancia: round2(totalGanancia),
    };
  }, [filteredSales]);

  function applyQuick(mode: 'today' | '7d' | 'month' | 'all') {
    const today = todayLocalKey();
    if (mode === 'today') {
      setDateFrom(today);
      setDateTo(today);
    } else if (mode === '7d') {
      setDateFrom(daysAgoLocalKey(6));
      setDateTo(today);
    } else if (mode === 'month') {
      setDateFrom(monthStartLocalKey());
      setDateTo(today);
    } else {
      setDateFrom('');
      setDateTo('');
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#111827]">Historial de Ventas</h1>
        <p className="text-sm text-[#6B7280]">
          Consulta tickets cobrados, productos vendidos y ganancia neta por periodo
        </p>
      </div>

      {/* Filtros por fecha */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Hoy', mode: 'today' as const },
            { label: '7 días', mode: '7d' as const },
            { label: 'Este mes', mode: 'month' as const },
            { label: 'Todo', mode: 'all' as const },
          ].map((btn) => (
            <button
              key={btn.mode}
              type="button"
              onClick={() => applyQuick(btn.mode)}
              className="h-9 px-3.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-xs font-semibold text-[#111827] cursor-pointer"
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#6B7280]">
            <span>Desde:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[#111827] text-xs"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#6B7280]">
            <span>Hasta:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[#111827] text-xs"
            />
          </label>
        </div>
      </div>

      {/* Resumen del periodo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Tickets del periodo</p>
          <p className="text-2xl font-bold text-[#111827] mt-1">{totals.tickets}</p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Total vendido</p>
          <p className="text-2xl font-bold text-[#2563EB] mt-1">
            {formatCurrency(totals.totalVendido)}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Ganancia neta generada</p>
          <p className="text-2xl font-bold text-[#059669] mt-1">
            {formatCurrency(totals.totalGanancia)}
          </p>
        </div>
      </div>

      {/* Lista responsiva de ventas con detalle expandible */}
      <div className="space-y-2.5">
        {filteredSales.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-sm text-[#6B7280]">
            No hay ventas registradas en el rango de fechas seleccionado.
          </div>
        ) : (
          filteredSales.map((sale) => {
            const isOpen = expandedSaleId === sale.uuid;
            return (
              <div
                key={sale.uuid}
                className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedSaleId(isOpen ? null : sale.uuid)}
                  className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F9FAFB] transition-colors cursor-pointer"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                      <ReceiptText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111827] truncate">{sale.folio}</p>
                      <p className="text-xs text-[#6B7280]">
                        {formatDateTime(sale.fecha)}
                        {sale.usuario_email ? ` · ${sale.usuario_email}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-sm sm:text-base font-bold text-[#111827]">
                        {formatCurrency(sale.total)}
                      </p>
                      <p className="text-xs font-semibold text-[#059669]">
                        Ganancia: {formatCurrency(sale.ganancia_neta)}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#6B7280]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#6B7280]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 sm:px-5 py-3">
                    {sale.detalle_ventas.length === 0 ? (
                      <p className="text-xs text-[#6B7280]">Sin líneas de detalle disponibles.</p>
                    ) : (
                      <div className="space-y-2">
                        {sale.detalle_ventas.map((d) => (
                          <div
                            key={d.uuid}
                            className="bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-[#111827] truncate">
                                {d.cantidad} × {d.producto_nombre}
                              </p>
                              <p className="text-xs text-[#6B7280]">
                                {d.producto_codigo} · Precio: {formatCurrency(d.precio_unitario)} ·
                                Costo c/IVA: {formatCurrency(d.costo_unitario_iva)}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-bold text-[#111827]">
                                {formatCurrency(d.subtotal)}
                              </p>
                              <p className="text-xs font-semibold text-[#059669]">
                                +{formatCurrency(d.ganancia_linea)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
