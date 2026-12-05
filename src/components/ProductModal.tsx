import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Camera, Plus, Smartphone, Sparkles, X } from 'lucide-react';
import { detectCompatibleModels, detectCompatibleModelsOnline } from '../lib/compatibilityRules';
import { calcMarginFromPrice, calcPriceFromMargin, formatCurrency } from '../lib/format';
import { CATEGORIES, type Product, type ProductInput } from '../types/database';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface ProductModalProps {
  open: boolean;
  product: Product | null;
  suggestedCode: string;
  onClose: () => void;
  onSave: (input: ProductInput, existingProduct: Product | null) => Promise<void>;
}

export function ProductModal({
  open,
  product,
  suggestedCode,
  onClose,
  onSave,
}: ProductModalProps) {
  const isEdit = product !== null;

  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [codigoBarras, setCodigoBarras] = useState('');
  const [costoText, setCostoText] = useState('');
  const [margenText, setMargenText] = useState('50');
  const [precioText, setPrecioText] = useState('');
  const [stockText, setStockText] = useState('1');
  const [stockMinText, setStockMinText] = useState('3');
  const [categoria, setCategoria] = useState<string>(CATEGORIES[0]);
  const [compatList, setCompatList] = useState<string[]>([]);
  const [compatDraft, setCompatDraft] = useState('');
  const [compatManual, setCompatManual] = useState(false);
  const [detectingOnline, setDetectingOnline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const costInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (product) {
      setCodigo(product.codigo);
      setNombre(product.nombre);
      setCodigoBarras(product.codigo_barras ?? '');
      setCostoText(product.costo_iva.toFixed(2));
      setMargenText(product.margen_pct.toFixed(2));
      setPrecioText(product.precio_venta.toFixed(2));
      setStockText(String(product.stock));
      setStockMinText(String(product.stock_minimo));
      setCategoria(product.categoria || CATEGORIES[0]);
      const loadedCompat = (product.compatibilidad || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      setCompatList(loadedCompat);
      setCompatDraft('');
      setCompatManual(loadedCompat.length > 0);
    } else {
      setCodigo(suggestedCode);
      setNombre('');
      setCodigoBarras('');
      setCostoText('');
      setMargenText('50');
      setPrecioText('');
      setStockText('1');
      setStockMinText('3');
      setCategoria(CATEGORIES[0]);
      setCompatList([]);
      setCompatDraft('');
      setCompatManual(false);
    }
  }, [open, product, suggestedCode]);

  useEffect(() => {
    if (!open || compatManual) return;
    if (categoria !== 'Micas' && categoria !== 'Fundas') return;
    setCompatList(detectCompatibleModels(nombre, categoria));
  }, [open, nombre, categoria, compatManual]);

  if (!open) return null;

  function handleCostChange(val: string) {
    setCostoText(val);
    const cost = Number.parseFloat(val);
    if (!Number.isFinite(cost) || cost < 0) return;

    const margin = Number.parseFloat(margenText);
    const price = Number.parseFloat(precioText);
    if (Number.isFinite(margin)) {
      setPrecioText(calcPriceFromMargin(cost, margin).toFixed(2));
    } else if (Number.isFinite(price) && cost > 0) {
      setMargenText(calcMarginFromPrice(cost, price).toFixed(2));
    }
  }

  function handleMarginChange(val: string) {
    setMargenText(val);
    const cost = Number.parseFloat(costoText);
    const margin = Number.parseFloat(val);
    if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(margin)) return;
    setPrecioText(calcPriceFromMargin(cost, margin).toFixed(2));
  }

  function handlePriceChange(val: string) {
    setPrecioText(val);
    const cost = Number.parseFloat(costoText);
    const price = Number.parseFloat(val);
    if (!Number.isFinite(cost) || !Number.isFinite(price) || price < 0) return;
    setMargenText(calcMarginFromPrice(cost, price).toFixed(2));
  }

  function handleBarcodeKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      costInputRef.current?.focus();
    }
  }

  const parsedCost = Number.parseFloat(costoText);
  const parsedPrice = Number.parseFloat(precioText);
  const unitProfit =
    Number.isFinite(parsedCost) && Number.isFinite(parsedPrice)
      ? parsedPrice - parsedCost
      : 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const costo = Number.parseFloat(costoText);
    const precio = Number.parseFloat(precioText);
    const margenParsed = Number.parseFloat(margenText);
    const stock = Number.parseInt(stockText, 10);
    const stockMin = Number.parseInt(stockMinText || '3', 10);

    if (!codigo.trim()) {
      setError('El campo Código es obligatorio.');
      return;
    }
    if (!nombre.trim()) {
      setError('El campo Nombre es obligatorio.');
      return;
    }
    if (!Number.isFinite(costo) || costo < 0) {
      setError('Ingresa un Costo c/IVA válido.');
      return;
    }
    if (!Number.isFinite(precio) || precio < 0) {
      setError('Ingresa un Precio de venta válido.');
      return;
    }
    if (!Number.isFinite(stock) || stock < 0) {
      setError('Ingresa un Stock válido (entero mayor o igual a 0).');
      return;
    }

    const finalMargin = Number.isFinite(margenParsed)
      ? margenParsed
      : calcMarginFromPrice(costo, precio);

    const supportsCompat = categoria === 'Micas' || categoria === 'Fundas';
    const pendingModels = compatDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const mergedCompat = Array.from(new Set([...compatList, ...pendingModels])).join(', ');

    setSaving(true);
    try {
      await onSave(
        {
          codigo: codigo.trim(),
          nombre: nombre.trim(),
          codigo_barras: codigoBarras.trim(),
          costo_iva: costo,
          margen_pct: finalMargin,
          precio_venta: precio,
          stock,
          stock_minimo: Number.isFinite(stockMin) && stockMin >= 0 ? stockMin : 3,
          categoria,
          compatibilidad: supportsCompat ? mergedCompat : '',
        },
        product,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] shadow-xl max-h-[92dvh] flex flex-col">
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div>
            <h2 id="product-modal-title" className="text-lg font-bold text-[#111827]">
              {isEdit ? 'Editar Producto' : 'Registrar Producto'}
            </h2>
            <p className="text-xs text-[#6B7280]">
              El margen y el precio se actualizan automáticamente en ambos sentidos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulario en el orden exacto de prioridad */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {/* 1. Código */}
          <div>
            <label className="block text-sm font-semibold text-[#111827] mb-1">
              1. Código *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="IRC-0001"
                className="flex-1 h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => setCodigo(suggestedCode)}
                className="h-11 px-3 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Autogenerar</span>
              </button>
            </div>
          </div>

          {/* 2. Nombre */}
          <div>
            <label className="block text-sm font-semibold text-[#111827] mb-1">
              2. Nombre *
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Cable USB-C Carga Rápida 1.5m"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          {/* 3. Código de barras */}
          <div>
            <label className="block text-sm font-semibold text-[#111827] mb-1">
              3. Código de barras
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={codigoBarras}
                onChange={(e) => setCodigoBarras(e.target.value)}
                onKeyDown={handleBarcodeKeyDown}
                placeholder="Escanea o captura código de barras"
                className="flex-1 h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="h-11 px-3 rounded-xl border border-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                title="Escanear con cámara"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden sm:inline">Cámara</span>
              </button>
            </div>
          </div>

          {/* 4. Costo c/IVA */}
          <div>
            <label className="block text-sm font-semibold text-[#111827] mb-1">
              4. Costo c/IVA ($) *
            </label>
            <input
              ref={costInputRef}
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              required
              value={costoText}
              onChange={(e) => handleCostChange(e.target.value)}
              placeholder="0.00"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          {/* 5. Margen (%) */}
          <div>
            <label className="block text-sm font-semibold text-[#111827] mb-1">
              5. Margen (%)
            </label>
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              value={margenText}
              onChange={(e) => handleMarginChange(e.target.value)}
              placeholder="50.00"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          {/* 6. Precio de venta */}
          <div>
            <label className="block text-sm font-semibold text-[#111827] mb-1">
              6. Precio de venta ($) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              required
              value={precioText}
              onChange={(e) => handlePriceChange(e.target.value)}
              placeholder="0.00"
              className="w-full h-11 px-3.5 rounded-xl border-2 border-[#2563EB] bg-white text-[#111827] text-base font-bold focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <p
              className={`text-xs font-semibold mt-1 ${
                unitProfit >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
              }`}
            >
              Ganancia por unidad: {formatCurrency(unitProfit)}
            </p>
          </div>

          {/* 7. Stock */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-[#111827] mb-1">
                7. Stock *
              </label>
              <input
                type="number"
                step="1"
                min="0"
                inputMode="numeric"
                required
                value={stockText}
                onChange={(e) => setStockText(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#6B7280] mb-1">
                Stock mínimo (alerta)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                inputMode="numeric"
                value={stockMinText}
                onChange={(e) => setStockMinText(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          {/* Categoría */}
          <div>
            <label className="block text-sm font-semibold text-[#111827] mb-1">
              Categoría
            </label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Teléfonos compatibles (visible al elegir Micas o Fundas) */}
          {(categoria === 'Micas' || categoria === 'Fundas') && (
            <div className="rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF]/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#2563EB]">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>
                    Teléfonos compatibles ({categoria === 'Micas' ? 'Mica' : 'Funda'})
                  </span>
                </div>
                <button
                  type="button"
                  disabled={detectingOnline}
                  onClick={() => {
                    setCompatManual(false);
                    setDetectingOnline(true);
                    void detectCompatibleModelsOnline(nombre, categoria)
                      .then((models) => setCompatList(models))
                      .finally(() => setDetectingOnline(false));
                  }}
                  className="h-7 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{detectingOnline ? 'Buscando...' : 'Autodetectar'}</span>
                </button>
              </div>
              <p className="text-xs text-[#6B7280]">
                Se autodetectan según el nombre del artículo; puedes agregar o quitar modelos.
              </p>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={compatDraft}
                  onChange={(e) => setCompatDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const items = compatDraft
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      if (items.length > 0) {
                        setCompatManual(true);
                        setCompatList((prev) => Array.from(new Set([...prev, ...items])));
                        setCompatDraft('');
                      }
                    }
                  }}
                  placeholder="Ej. Tecno Pop 9, Spark 30C"
                  className="flex-1 h-10 px-3 rounded-xl border border-[#D1D5DB] bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const items = compatDraft
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (items.length > 0) {
                      setCompatManual(true);
                      setCompatList((prev) => Array.from(new Set([...prev, ...items])));
                      setCompatDraft('');
                    }
                  }}
                  className="h-10 px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar</span>
                </button>
              </div>

              {compatList.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {compatList.map((model) => (
                    <span
                      key={model}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#2563EB]/30 text-xs font-semibold text-[#111827]"
                    >
                      <span>{model}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCompatManual(true);
                          setCompatList((prev) => prev.filter((item) => item !== model));
                        }}
                        className="text-[#6B7280] hover:text-[#DC2626] cursor-pointer"
                        aria-label={`Quitar ${model}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-sm font-semibold text-[#111827] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-sm font-semibold text-white cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar producto'}
            </button>
          </div>
        </form>
      </div>
      <BarcodeScannerModal
        open={scannerOpen}
        title="Escanear código de barras del producto"
        onDetected={(code) => {
          setCodigoBarras(code);
          costInputRef.current?.focus();
        }}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
