import { useMemo, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Minus, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { formatCurrency, round2 } from '../lib/format';
import { registerSale, type SaleReceipt, type WebCartItem } from '../services/salesService';
import type { Product } from '../types/database';

interface PosViewProps {
  products: Product[];
  userEmail: string;
  onSaleCompleted: () => Promise<void>;
}

export function PosView({ products, userEmail, onSaleCompleted }: PosViewProps) {
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<WebCartItem[]>([]);
  const [cashText, setCashText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    null,
  );
  const [lastReceipt, setLastReceipt] = useState<SaleReceipt | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    return products
      .filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.codigo.toLowerCase().includes(q) ||
          (p.codigo_barras ?? '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [products, query]);

  const total = useMemo(
    () => round2(cart.reduce((acc, item) => acc + item.precio_venta * item.cantidad, 0)),
    [cart],
  );
  const totalPieces = useMemo(() => cart.reduce((acc, item) => acc + item.cantidad, 0), [cart]);

  const parsedCash = useMemo(() => {
    const clean = cashText.trim().replace(',', '').replace('$', '');
    if (!clean) return null;
    const val = Number.parseFloat(clean);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }, [cashText]);

  const changeAmount = parsedCash !== null ? round2(parsedCash - total) : null;

  function addToCart(product: Product) {
    setLastReceipt(null);
    if (product.stock <= 0) {
      setFeedback({ type: 'err', text: `"${product.nombre}" está agotado (Stock: 0).` });
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.producto_uuid === product.uuid);
      if (existing) {
        if (existing.cantidad + 1 > product.stock) {
          setFeedback({
            type: 'err',
            text: `Stock máximo alcanzado para "${product.nombre}" (Disponible: ${product.stock}).`,
          });
          return prev;
        }
        setFeedback({
          type: 'ok',
          text: `Agregado: ${product.nombre} (${formatCurrency(existing.precio_venta)})`,
        });
        return prev.map((i) =>
          i.producto_uuid === product.uuid
            ? { ...i, cantidad: i.cantidad + 1, stock_disponible: product.stock }
            : i,
        );
      }
      setFeedback({
        type: 'ok',
        text: `Agregado: ${product.nombre} (${formatCurrency(product.precio_venta)})`,
      });
      return [
        ...prev,
        {
          producto_uuid: product.uuid,
          codigo: product.codigo,
          nombre: product.nombre,
          costo_iva: product.costo_iva,
          precio_venta: product.precio_venta,
          precio_editado: false,
          cantidad: 1,
          stock_disponible: product.stock,
        },
      ];
    });
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;

    const exact = products.find(
      (p) => (p.codigo_barras ?? '').toLowerCase() === q || p.codigo.toLowerCase() === q,
    );
    if (exact) {
      addToCart(exact);
      setQuery('');
      searchInputRef.current?.focus();
      return;
    }

    if (suggestions.length === 1) {
      addToCart(suggestions[0]);
      setQuery('');
      searchInputRef.current?.focus();
    } else if (suggestions.length === 0) {
      setFeedback({ type: 'err', text: `No se encontró ningún producto para "${query.trim()}".` });
    }
  }

  function changeQty(prodUuid: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.producto_uuid !== prodUuid) return item;
          const nextQty = item.cantidad + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.stock_disponible) {
            setFeedback({
              type: 'err',
              text: `Disponible en inventario: ${item.stock_disponible} unidad(es) de "${item.nombre}".`,
            });
            return item;
          }
          return { ...item, cantidad: nextQty };
        })
        .filter((x): x is WebCartItem => x !== null),
    );
  }

  function updateItemPrice(prodUuid: string, rawVal: string) {
    const parsed = Number.parseFloat(rawVal);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const rounded = round2(parsed);
    setCart((prev) =>
      prev.map((item) =>
        item.producto_uuid === prodUuid
          ? { ...item, precio_venta: rounded, precio_editado: true }
          : item,
      ),
    );
  }

  function removeItem(prodUuid: string) {
    setCart((prev) => prev.filter((item) => item.producto_uuid !== prodUuid));
  }

  async function handleCheckout() {
    if (cart.length === 0) {
      setFeedback({ type: 'err', text: 'Agrega al menos un producto al carrito.' });
      return;
    }
    if (parsedCash === null || parsedCash < total) {
      setFeedback({
        type: 'err',
        text: 'Ingresa un monto en "Efectivo recibido" igual o mayor al total.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const receipt = await registerSale(cart, parsedCash, userEmail);
      setCart([]);
      setCashText('');
      setQuery('');
      setLastReceipt(receipt);
      setFeedback({
        type: 'ok',
        text: `Venta ${receipt.folio} registrada · Cambio: ${formatCurrency(receipt.cambio)}`,
      });
      await onSaleCompleted();
      searchInputRef.current?.focus();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo registrar la venta.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#111827]">Registrar Venta</h1>
        <p className="text-sm text-[#6B7280]">
          Agrega productos, ajusta el precio final si aplicas rebaja y cobra al instante
        </p>
      </div>

      {lastReceipt && (
        <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
            <div className="text-sm">
              <p className="font-bold text-[#111827]">
                Venta {lastReceipt.folio} registrada con éxito
              </p>
              <p className="text-[#059669] font-semibold">
                Total: {formatCurrency(lastReceipt.total)} · Cambio:{' '}
                {formatCurrency(lastReceipt.cambio)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastReceipt(null)}
            className="text-xs font-semibold text-[#6B7280] hover:text-[#111827] cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Columna izquierda: Escáner/Búsqueda + Carrito */}
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre, código o código de barras..."
                className="w-full h-12 pl-10 pr-4 rounded-xl border-2 border-[#2563EB] bg-white text-sm sm:text-base text-[#111827] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-12 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer shrink-0"
            >
              Agregar
            </button>
          </form>

          {feedback && (
            <p
              className={`text-xs font-semibold ${
                feedback.type === 'err'
                  ? 'text-[#DC2626]'
                  : feedback.type === 'ok'
                    ? 'text-[#059669]'
                    : 'text-[#6B7280]'
              }`}
            >
              {feedback.text}
            </p>
          )}

          {/* Lista rápida de coincidencias */}
          {suggestions.length > 0 && (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] divide-y divide-[#E5E7EB] max-h-60 overflow-y-auto">
              {suggestions.map((p) => (
                <button
                  key={p.uuid}
                  type="button"
                  onClick={() => {
                    addToCart(p);
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">{p.nombre}</p>
                    <p className="text-xs text-[#6B7280]">
                      {p.codigo} · Stock: {p.stock}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-[#2563EB] shrink-0">
                    {formatCurrency(p.precio_venta)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Carrito */}
          <div className="space-y-2.5">
            {cart.length === 0 ? (
              <div className="border border-dashed border-[#E5E7EB] rounded-xl p-10 text-center text-sm text-[#6B7280] flex flex-col items-center gap-2">
                <ShoppingCart className="w-7 h-7 text-[#9CA3AF]" />
                <span>El carrito está vacío. Busca o escanea un accesorio arriba.</span>
              </div>
            ) : (
              cart.map((item) => {
                const subtotal = round2(item.precio_venta * item.cantidad);
                return (
                  <div
                    key={item.producto_uuid}
                    className="border border-[#E5E7EB] rounded-xl p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#111827]">{item.nombre}</p>
                        <p className="text-xs text-[#6B7280]">
                          {item.codigo} · Disponible: {item.stock_disponible}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.producto_uuid)}
                        className="p-2 rounded-lg text-[#DC2626] bg-red-50 hover:bg-red-100 cursor-pointer shrink-0"
                        aria-label={`Quitar ${item.nombre}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E7EB]">
                      {/* Precio final editable individualmente */}
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#6B7280]">
                        <span>Precio final ($):</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          inputMode="decimal"
                          defaultValue={item.precio_venta.toFixed(2)}
                          onChange={(e) => updateItemPrice(item.producto_uuid, e.target.value)}
                          className={`w-24 h-10 px-2.5 rounded-lg border text-right text-sm font-bold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${
                            item.precio_editado
                              ? 'border-[#2563EB] bg-[#EFF6FF]'
                              : 'border-[#D1D5DB] bg-white'
                          }`}
                        />
                      </label>

                      {/* Cantidad */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => changeQty(item.producto_uuid, -1)}
                          className="w-10 h-10 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] flex items-center justify-center cursor-pointer"
                          aria-label="Disminuir cantidad"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold text-[#111827]">
                          {item.cantidad}
                        </span>
                        <button
                          type="button"
                          onClick={() => changeQty(item.producto_uuid, 1)}
                          className="w-10 h-10 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] flex items-center justify-center cursor-pointer"
                          aria-label="Aumentar cantidad"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="text-right ml-auto">
                        <p className="text-[11px] text-[#6B7280]">Subtotal</p>
                        <p className="text-base font-bold text-[#111827]">
                          {formatCurrency(subtotal)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Columna derecha: Panel de cobro y cambio */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[#6B7280]">
              Total a cobrar
            </p>
            <p className="text-4xl font-bold text-[#111827] mt-1">{formatCurrency(total)}</p>
            <p className="text-xs text-[#6B7280] mt-1">
              {cart.length} artículo(s) · {totalPieces} pieza(s)
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold text-[#111827]">
              Efectivo recibido ($)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={cashText}
              onChange={(e) => setCashText(e.target.value)}
              placeholder="0.00"
              className="w-full h-12 px-4 rounded-xl border border-[#D1D5DB] bg-white text-right text-xl font-bold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => total > 0 && setCashText(total.toFixed(2))}
                className="h-9 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-bold cursor-pointer"
              >
                Exacto
              </button>
              {[50, 100, 200, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCashText(amt.toFixed(2))}
                  className="h-9 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-xs font-bold text-[#111827] cursor-pointer"
                >
                  ${amt}
                </button>
              ))}
            </div>
          </div>

          {/* Cambio en tiempo real */}
          <div
            className={`rounded-xl border p-4 ${
              total <= 0 || changeAmount === null
                ? 'border-[#E5E7EB] bg-[#F9FAFB]'
                : changeAmount >= 0
                  ? 'border-[#059669] bg-[#ECFDF5]'
                  : 'border-[#DC2626] bg-[#FEF2F2]'
            }`}
          >
            <p
              className={`text-xs font-bold uppercase ${
                total <= 0 || changeAmount === null
                  ? 'text-[#6B7280]'
                  : changeAmount >= 0
                    ? 'text-[#059669]'
                    : 'text-[#DC2626]'
              }`}
            >
              {total <= 0 || changeAmount === null
                ? 'Cambio'
                : changeAmount >= 0
                  ? 'Cambio a entregar'
                  : 'Falta efectivo'}
            </p>
            <p
              className={`text-2xl sm:text-3xl font-bold mt-1 ${
                total <= 0 || changeAmount === null
                  ? 'text-[#111827]'
                  : changeAmount >= 0
                    ? 'text-[#059669]'
                    : 'text-[#DC2626]'
              }`}
            >
              {total <= 0 || changeAmount === null
                ? '$0.00'
                : changeAmount >= 0
                  ? formatCurrency(changeAmount)
                  : `Faltan ${formatCurrency(Math.abs(changeAmount))}`}
            </p>
          </div>

          <button
            type="button"
            disabled={submitting || cart.length === 0}
            onClick={() => void handleCheckout()}
            className="w-full h-13 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-base font-bold transition-colors cursor-pointer"
          >
            {submitting ? 'Registrando venta...' : 'Cobrar y Registrar Venta'}
          </button>

          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setCashText('');
                setFeedback(null);
              }}
              className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-xs font-semibold text-[#6B7280] cursor-pointer"
            >
              Limpiar carrito
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
