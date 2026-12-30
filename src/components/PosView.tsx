import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  Zap,
} from 'lucide-react';
import { formatCurrency, round2, todayLocalKey } from '../lib/format';
import {
  buildWhatsAppTicketUrl,
  computeTopProducts,
  printWebTicket,
  registerSale,
  type SaleReceipt,
  type WebCartItem,
} from '../services/salesService';
import type { PaymentMethod, Product, SaleWithDetails } from '../types/database';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface PosViewProps {
  products: Product[];
  sales: SaleWithDetails[];
  userEmail: string;
  onSaleCompleted: () => Promise<void>;
}

const PAYMENT_OPTIONS: { key: PaymentMethod; label: string }[] = [
  { key: 'efectivo', label: 'Efectivo' },
  { key: 'tarjeta', label: 'Tarjeta' },
  { key: 'transferencia', label: 'Transf.' },
  { key: 'mixto', label: 'Mixto' },
];

export function PosView({ products, sales, userEmail, onSaleCompleted }: PosViewProps) {
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<WebCartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [saleDate, setSaleDate] = useState<string>(() => todayLocalKey());
  const [cashText, setCashText] = useState('');
  const [cardText, setCardText] = useState('0');
  const [transferText, setTransferText] = useState('0');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    null,
  );
  const [lastReceipt, setLastReceipt] = useState<SaleReceipt | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const topProducts = useMemo(() => computeTopProducts(products, sales, 8), [products, sales]);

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

  const parsedCard = Math.max(0, Number.parseFloat(cardText || '0') || 0);
  const parsedTransfer = Math.max(0, Number.parseFloat(transferText || '0') || 0);

  const changeAmount = useMemo(() => {
    if (paymentMethod === 'tarjeta' || paymentMethod === 'transferencia') return 0;
    if (paymentMethod === 'mixto') {
      return round2((parsedCash ?? 0) + parsedCard + parsedTransfer - total);
    }
    if (parsedCash === null) return null;
    return round2(parsedCash - total);
  }, [paymentMethod, parsedCash, parsedCard, parsedTransfer, total]);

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

  function handleCodeOrQuery(raw: string) {
    const q = raw.trim().toLowerCase();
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

    const found = products.filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        p.codigo.toLowerCase().includes(q) ||
        (p.codigo_barras ?? '').toLowerCase().includes(q),
    );
    if (found.length === 1) {
      addToCart(found[0]);
      setQuery('');
      searchInputRef.current?.focus();
    } else if (found.length === 0) {
      setFeedback({ type: 'err', text: `No se encontró ningún producto para "${raw.trim()}".` });
    }
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    handleCodeOrQuery(query);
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
    if (paymentMethod === 'efectivo' && (parsedCash === null || parsedCash < total)) {
      setFeedback({
        type: 'err',
        text: 'Ingresa un monto en "Efectivo recibido" igual o mayor al total.',
      });
      return;
    }
    if (paymentMethod === 'mixto' && round2((parsedCash ?? 0) + parsedCard + parsedTransfer) < total) {
      setFeedback({
        type: 'err',
        text: 'La suma de Efectivo + Tarjeta + Transferencia no cubre el total.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const receipt = await registerSale(
        cart,
        {
          metodo_pago: paymentMethod,
          efectivo_recibido: parsedCash ?? 0,
          pago_tarjeta: paymentMethod === 'mixto' ? parsedCard : 0,
          pago_transferencia: paymentMethod === 'mixto' ? parsedTransfer : 0,
        },
        userEmail,
        saleDate,
      );
      setCart([]);
      setCashText('');
      setCardText('0');
      setTransferText('0');
      setSaleDate(todayLocalKey());
      setQuery('');
      setLastReceipt(receipt);
      setFeedback({
        type: 'ok',
        text: `Venta ${receipt.folio} registrada (${receipt.metodo_pago}) · Cambio: ${formatCurrency(receipt.cambio)}`,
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
          Escanea con cámara, usa productos rápidos o ajusta el precio final por artículo
        </p>
      </div>

      {lastReceipt && (
        <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
            <div className="text-sm">
              <p className="font-bold text-[#111827]">
                Venta {lastReceipt.folio} registrada ({lastReceipt.metodo_pago})
              </p>
              <p className="text-[#059669] font-semibold">
                Total: {formatCurrency(lastReceipt.total)} · Cambio:{' '}
                {formatCurrency(lastReceipt.cambio)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildWhatsAppTicketUrl(
                lastReceipt.folio,
                lastReceipt.fecha,
                lastReceipt.metodo_pago,
                lastReceipt.total,
                lastReceipt.cambio,
                lastReceipt.items.map((i) => ({
                  nombre: i.nombre,
                  cantidad: i.cantidad,
                  precio_unitario: i.precio_venta,
                  subtotal: round2(i.precio_venta * i.cantidad),
                })),
              )}
              target="_blank"
              rel="noreferrer"
              className="h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() =>
                printWebTicket(
                  lastReceipt.folio,
                  lastReceipt.fecha,
                  lastReceipt.metodo_pago,
                  lastReceipt.total,
                  lastReceipt.efectivo_recibido,
                  lastReceipt.cambio,
                  lastReceipt.items.map((i) => ({
                    nombre: i.nombre,
                    cantidad: i.cantidad,
                    precio_unitario: i.precio_venta,
                    subtotal: round2(i.precio_venta * i.cantidad),
                  })),
                )
              }
              className="h-9 px-3 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#111827] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Columna izquierda: Escáner/Búsqueda + Productos rápidos + Carrito */}
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre, código o barras..."
                className="w-full h-12 pl-10 pr-4 rounded-xl border-2 border-[#2563EB] bg-white text-sm sm:text-base text-[#111827] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="h-12 w-12 rounded-xl border border-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center shrink-0 cursor-pointer"
              title="Escanear código de barras con cámara"
              aria-label="Abrir cámara escáner"
            >
              <Camera className="w-5 h-5" />
            </button>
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

          {/* Productos rápidos (Top 8 más vendidos) */}
          {topProducts.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6B7280]">
                <Zap className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Productos rápidos</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {topProducts.map((p) => (
                  <button
                    key={p.uuid}
                    type="button"
                    onClick={() => addToCart(p)}
                    className="p-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#EFF6FF] hover:border-[#2563EB]/40 text-left transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[#111827] line-clamp-1">{p.nombre}</p>
                    <p className="text-xs font-bold text-[#2563EB] mt-0.5">
                      {formatCurrency(p.precio_venta)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Carrito */}
          <div className="space-y-2.5">
            {cart.length === 0 ? (
              <div className="border border-dashed border-[#E5E7EB] rounded-xl p-10 text-center text-sm text-[#6B7280] flex flex-col items-center gap-2">
                <ShoppingCart className="w-7 h-7 text-[#9CA3AF]" />
                <span>El carrito está vacío. Toca un producto rápido o escanea arriba.</span>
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

        {/* Columna derecha: Método de pago, cobro y cambio */}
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

          {/* Fecha de venta (hoy por defecto, editable manualmente) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pos-sale-date" className="block text-xs font-bold uppercase text-[#6B7280]">
                Fecha de venta
              </label>
              <span
                className={`text-[11px] font-bold ${
                  saleDate === todayLocalKey() ? 'text-[#059669]' : 'text-[#D97706]'
                }`}
              >
                {saleDate === todayLocalKey() ? 'Hoy' : 'Fecha manual'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="pos-sale-date"
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="flex-1 h-10 px-3 rounded-lg border border-[#D1D5DB] bg-white text-sm font-semibold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              {saleDate !== todayLocalKey() && (
                <button
                  type="button"
                  onClick={() => setSaleDate(todayLocalKey())}
                  className="h-10 px-3 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-bold cursor-pointer shrink-0"
                >
                  Hoy
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase text-[#6B7280]">
              Método de pago
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {PAYMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPaymentMethod(opt.key)}
                  className={`h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    paymentMethod === opt.key
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F9FAFB] text-[#111827] border border-[#E5E7EB] hover:bg-[#F3F4F6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === 'mixto' && (
            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
              <label className="block text-xs font-semibold text-[#6B7280]">
                <span>Tarjeta ($)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={cardText}
                  onChange={(e) => setCardText(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-[#D1D5DB] bg-white text-right text-sm font-bold text-[#111827]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#6B7280]">
                <span>Transferencia ($)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={transferText}
                  onChange={(e) => setTransferText(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-[#D1D5DB] bg-white text-right text-sm font-bold text-[#111827]"
                />
              </label>
            </div>
          )}

          {(paymentMethod === 'efectivo' || paymentMethod === 'mixto') && (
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
          )}

          {/* Cambio / Estado del pago */}
          <div
            className={`rounded-xl border p-4 ${
              total <= 0 || changeAmount === null
                ? 'border-[#E5E7EB] bg-[#F9FAFB]'
                : paymentMethod === 'tarjeta' || paymentMethod === 'transferencia'
                  ? 'border-[#2563EB] bg-[#EFF6FF]'
                  : changeAmount >= 0
                    ? 'border-[#059669] bg-[#ECFDF5]'
                    : 'border-[#DC2626] bg-[#FEF2F2]'
            }`}
          >
            <p
              className={`text-xs font-bold uppercase ${
                total <= 0 || changeAmount === null
                  ? 'text-[#6B7280]'
                  : paymentMethod === 'tarjeta' || paymentMethod === 'transferencia'
                    ? 'text-[#2563EB]'
                    : changeAmount >= 0
                      ? 'text-[#059669]'
                      : 'text-[#DC2626]'
              }`}
            >
              {total <= 0 || changeAmount === null
                ? 'Cambio'
                : paymentMethod === 'tarjeta'
                  ? 'Cobro con Tarjeta'
                  : paymentMethod === 'transferencia'
                    ? 'Cobro por Transferencia'
                    : changeAmount >= 0
                      ? 'Cambio a entregar'
                      : 'Falta para completar'}
            </p>
            <p
              className={`text-2xl sm:text-3xl font-bold mt-1 ${
                total <= 0 || changeAmount === null
                  ? 'text-[#111827]'
                  : paymentMethod === 'tarjeta' || paymentMethod === 'transferencia'
                    ? 'text-[#2563EB]'
                    : changeAmount >= 0
                      ? 'text-[#059669]'
                      : 'text-[#DC2626]'
              }`}
            >
              {total <= 0 || changeAmount === null
                ? '$0.00'
                : paymentMethod === 'tarjeta' || paymentMethod === 'transferencia'
                  ? formatCurrency(total)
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
                setCardText('0');
                setTransferText('0');
                setFeedback(null);
              }}
              className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-xs font-semibold text-[#6B7280] cursor-pointer"
            >
              Limpiar carrito
            </button>
          )}
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        title="Escanear accesorio para vender"
        onDetected={(code) => handleCodeOrQuery(code)}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
