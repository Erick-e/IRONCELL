import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  History,
  MessageCircle,
  Printer,
  ReceiptText,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  daysAgoLocalKey,
  formatCurrency,
  formatDateTime,
  monthStartLocalKey,
  round2,
  todayLocalKey,
  toLocalDateKey,
} from '../lib/format';
import {
  downloadLocalBackupJson,
  exportInventoryXlsx,
  exportSalesXlsx,
  restoreInventoryBackupJson,
} from '../services/exportBackupService';
import {
  buildWhatsAppTicketUrl,
  cancelSale,
  printWebTicket,
} from '../services/salesService';
import type { Product, SaleWithDetails } from '../types/database';

interface SalesHistoryViewProps {
  sales: SaleWithDetails[];
  products: Product[];
  userEmail: string;
  onDataRestored: () => Promise<void>;
  onOpenKardex: () => void;
}

export function SalesHistoryView({
  sales,
  products,
  userEmail,
  onDataRestored,
  onOpenKardex,
}: SalesHistoryViewProps) {
  const [dateFrom, setDateFrom] = useState(monthStartLocalKey());
  const [dateTo, setDateTo] = useState(todayLocalKey());
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    let activas = 0;
    for (const s of filteredSales) {
      if (s.estado === 'devuelta') continue;
      totalVendido += s.total;
      totalGanancia += s.ganancia_neta;
      activas += 1;
    }
    return {
      tickets: activas,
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

  async function handleCancelSale(sale: SaleWithDetails) {
    const motivo = window.prompt(
      `¿Devolver / cancelar el ticket ${sale.folio} (${formatCurrency(sale.total)})?\n\nIngresa el motivo (el stock regresará automáticamente):`,
      'Garantía / Devolución de cliente',
    );
    if (motivo === null) return;
    setCancellingId(sale.uuid);
    setStatusMsg(null);
    try {
      await cancelSale(sale, motivo, userEmail);
      await onDataRestored();
      setStatusMsg({
        type: 'ok',
        text: `Ticket ${sale.folio} marcado como DEVUELTO y unidades regresadas al stock.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo devolver la venta.',
      });
    } finally {
      setCancellingId(null);
    }
  }

  async function handleRestoreFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const confirmed = window.confirm(
      `¿Restaurar los productos del respaldo "${file.name}" en tu catálogo en la nube?`,
    );
    if (!confirmed) return;

    setRestoring(true);
    setStatusMsg(null);
    try {
      const text = await file.text();
      const count = await restoreInventoryBackupJson(text);
      await onDataRestored();
      setStatusMsg({
        type: 'ok',
        text: `Respaldo restaurado correctamente (${count} producto(s) sincronizados).`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo restaurar el respaldo.',
      });
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabecera + Herramientas */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#111827]">
            Historial y Respaldos
          </h1>
          <p className="text-sm text-[#6B7280]">
            Consulta tickets, devoluciones, kardex, exportación Excel y respaldos locales
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenKardex}
            className="h-10 px-3 rounded-xl border border-[#E5E7EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <History className="w-4 h-4" />
            <span>Ver Kardex</span>
          </button>

          <button
            type="button"
            onClick={() => exportInventoryXlsx(products)}
            className="h-10 px-3 rounded-xl border border-[#2563EB] bg-white hover:bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Inventario (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => exportSalesXlsx(filteredSales)}
            className="h-10 px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Ventas (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadLocalBackupJson(products, sales);
              setStatusMsg({ type: 'ok', text: 'Respaldo local (.json) descargado.' });
            }}
            className="h-10 px-3 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#111827] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Respaldo</span>
          </button>

          <button
            type="button"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
            className="h-10 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[#D97706] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            <span>{restoring ? 'Restaurando...' : 'Restaurar'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleRestoreFile(e)}
            className="hidden"
          />
        </div>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            statusMsg.type === 'ok'
              ? 'border-emerald-200 bg-[#ECFDF5] text-[#059669]'
              : 'border-red-200 bg-red-50 text-[#DC2626]'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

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
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Tickets activos</p>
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

      {/* Lista responsiva de ventas */}
      <div className="space-y-2.5">
        {filteredSales.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-sm text-[#6B7280]">
            No hay ventas registradas en el rango de fechas seleccionado.
          </div>
        ) : (
          filteredSales.map((sale) => {
            const isOpen = expandedSaleId === sale.uuid;
            const isReturned = sale.estado === 'devuelta';
            const ticketLines = sale.detalle_ventas.map((d) => ({
              nombre: d.producto_nombre,
              cantidad: d.cantidad,
              precio_unitario: d.precio_unitario,
              subtotal: d.subtotal,
            }));

            return (
              <div
                key={sale.uuid}
                className={`bg-white border rounded-xl overflow-hidden ${
                  isReturned ? 'border-red-200' : 'border-[#E5E7EB]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedSaleId(isOpen ? null : sale.uuid)}
                  className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F9FAFB] transition-colors cursor-pointer"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isReturned ? 'bg-red-50 text-[#DC2626]' : 'bg-[#EFF6FF] text-[#2563EB]'
                      }`}
                    >
                      <ReceiptText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#111827] truncate">{sale.folio}</p>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#6B7280] capitalize">
                          {sale.metodo_pago}
                        </span>
                        {isReturned && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-[#DC2626] border border-red-200">
                            DEVUELTA
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B7280]">
                        {formatDateTime(sale.fecha)}
                        {sale.usuario_email ? ` · ${sale.usuario_email}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p
                        className={`text-sm sm:text-base font-bold ${
                          isReturned ? 'line-through text-[#6B7280]' : 'text-[#111827]'
                        }`}
                      >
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
                  <div className="border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 sm:px-5 py-3 space-y-3">
                    {sale.motivo_cancelacion && (
                      <p className="text-xs text-[#DC2626] font-semibold">
                        Motivo devolución: {sale.motivo_cancelacion}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <a
                        href={buildWhatsAppTicketUrl(
                          sale.folio,
                          sale.fecha,
                          sale.metodo_pago,
                          sale.total,
                          sale.cambio,
                          ticketLines,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          printWebTicket(
                            sale.folio,
                            sale.fecha,
                            sale.metodo_pago,
                            sale.total,
                            sale.efectivo_recibido,
                            sale.cambio,
                            ticketLines,
                          )
                        }
                        className="h-8 px-3 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#111827] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Imprimir ticket</span>
                      </button>
                      {!isReturned && (
                        <button
                          type="button"
                          disabled={cancellingId === sale.uuid}
                          onClick={() => void handleCancelSale(sale)}
                          className="h-8 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#DC2626] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            {cancellingId === sale.uuid ? 'Devolviendo...' : 'Devolver / Cancelar'}
                          </span>
                        </button>
                      )}
                    </div>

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
