import { useEffect, useState } from 'react';
import { History, X } from 'lucide-react';
import { formatDateTime } from '../lib/format';
import { fetchMovements } from '../services/inventoryService';
import type { Product, StockMovement } from '../types/database';

interface KardexModalProps {
  open: boolean;
  product: Product | null;
  onClose: () => void;
}

const TYPE_LABEL: Record<string, { label: string; cls: string }> = {
  entrada: { label: 'Entrada', cls: 'bg-[#ECFDF5] text-[#059669]' },
  salida_venta: { label: 'Venta', cls: 'bg-[#EFF6FF] text-[#2563EB]' },
  ajuste: { label: 'Ajuste', cls: 'bg-amber-50 text-[#D97706]' },
  devolucion: { label: 'Devolución', cls: 'bg-purple-50 text-purple-700' },
};

export function KardexModal({ open, product, onClose }: KardexModalProps) {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    fetchMovements(product?.uuid, 200)
      .then(setMovements)
      .catch((err) => setError(err instanceof Error ? err.message : 'Error cargando kardex'))
      .finally(() => setLoading(false));
  }, [open, product]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] shadow-xl max-h-[88dvh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-base sm:text-lg font-bold text-[#111827] truncate">
                Kardex de Movimientos
              </h2>
            </div>
            <p className="text-xs text-[#6B7280] truncate">
              {product
                ? `${product.codigo} · ${product.nombre} (Stock actual: ${product.stock})`
                : 'Todos los movimientos recientes de inventario'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          {loading ? (
            <p className="text-center text-sm text-[#6B7280] py-10">Cargando movimientos...</p>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : movements.length === 0 ? (
            <p className="text-center text-sm text-[#6B7280] py-10">
              No hay movimientos registrados todavía.
            </p>
          ) : (
            <div className="space-y-2">
              {movements.map((m) => {
                const badge = TYPE_LABEL[m.tipo] ?? {
                  label: m.tipo,
                  cls: 'bg-[#F3F4F6] text-[#111827]',
                };
                const isNeg = m.cantidad_delta < 0;
                return (
                  <div
                    key={m.uuid}
                    className="border border-[#E5E7EB] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-xs font-bold text-[#111827]">
                          {m.producto_codigo} · {m.producto_nombre}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280] mt-1">
                        {m.motivo || 'Sin motivo'} · {formatDateTime(m.fecha)}
                        {m.usuario_email ? ` · ${m.usuario_email}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 sm:text-right">
                      <span
                        className={`text-sm font-bold ${
                          isNeg ? 'text-[#DC2626]' : 'text-[#059669]'
                        }`}
                      >
                        {m.cantidad_delta > 0 ? `+${m.cantidad_delta}` : m.cantidad_delta}
                      </span>
                      <span className="text-xs font-semibold text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] px-2 py-1 rounded-lg">
                        {m.stock_anterior} → {m.stock_nuevo}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
