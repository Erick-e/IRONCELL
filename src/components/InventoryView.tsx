import { useMemo, useState } from 'react';
import { Camera, History, Minus, Pencil, Plus, Search, Smartphone, Trash2 } from 'lucide-react';
import { formatCurrency, formatPercent } from '../lib/format';
import { CATEGORIES, type Product } from '../types/database';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface InventoryViewProps {
  products: Product[];
  busyProductId: string | null;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onAdjustStock: (product: Product, delta: number) => void;
  onOpenKardex: (product: Product | null) => void;
}

export function InventoryView({
  products,
  busyProductId,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onAdjustStock,
  onOpenKardex,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [includeCompatibility, setIncludeCompatibility] = useState(true);
  const [scannerOpen, setScannerOpen] = useState(false);

  const isCompatFilter = selectedCategory === 'Micas' || selectedCategory === 'Fundas';
  const searchTerm = search.trim();

  function renderCompatibilityBadges(rawCompat: string) {
    const models = rawCompat
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (models.length === 0) return null;

    const q = searchTerm.toLowerCase();
    const sorted = q && includeCompatibility
      ? [
          ...models.filter((m) => m.toLowerCase().includes(q)),
          ...models.filter((m) => !m.toLowerCase().includes(q)),
        ]
      : models;

    return (
      <div className="flex flex-wrap gap-1 mt-1.5">
        {sorted.slice(0, 8).map((model) => {
          const isMatch = Boolean(q && includeCompatibility && model.toLowerCase().includes(q));
          return (
            <span
              key={model}
              className={`inline-block text-[11px] px-2 py-0.5 rounded-md border ${
                isMatch
                  ? 'bg-[#FEF08A] text-[#111827] border-[#EAB308] font-bold'
                  : 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/20 font-medium'
              }`}
            >
              {model}
            </span>
          );
        })}
        {sorted.length > 8 && (
          <span className="inline-block text-[11px] px-2 py-0.5 rounded-md bg-[#F3F4F6] text-[#6B7280] font-medium">
            +{sorted.length - 8} más
          </span>
        )}
      </div>
    );
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'Todas' && p.categoria !== selectedCategory) return false;
      if (onlyLowStock && p.stock > p.stock_minimo) return false;
      if (!q) return true;
      const baseMatch =
        p.nombre.toLowerCase().includes(q) ||
        p.codigo.toLowerCase().includes(q) ||
        (p.codigo_barras ?? '').toLowerCase().includes(q);
      if (baseMatch) return true;
      if (isCompatFilter && includeCompatibility) {
        return (p.compatibilidad ?? '').toLowerCase().includes(q);
      }
      return false;
    });
  }, [products, search, selectedCategory, onlyLowStock, isCompatFilter, includeCompatibility]);

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#111827]">
            Inventario de Accesorios
          </h1>
          <p className="text-sm text-[#6B7280]">
            {filtered.length} producto(s) mostrado(s) · Ajuste rápido + / − sincronizado
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenKardex(null)}
            className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] text-[#2563EB] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <History className="w-4 h-4" />
            <span>Kardex</span>
          </button>
          <button
            type="button"
            onClick={onAddProduct}
            className="h-11 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo producto</span>
          </button>
        </div>
      </div>

      {/* Buscador y Filtros */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex gap-2 flex-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isCompatFilter && includeCompatibility
                    ? 'Buscar accesorio o teléfono compatible (ej. iPhone 11, Poco X5, Pop 9)...'
                    : 'Buscar por nombre, código o código de barras...'
                }
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#D1D5DB] bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="h-11 w-11 rounded-xl border border-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center shrink-0 cursor-pointer"
              title="Buscar con cámara"
            >
              <Camera className="w-5 h-5" />
            </button>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 h-11 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-sm font-medium text-[#111827] cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={onlyLowStock}
              onChange={(e) => setOnlyLowStock(e.target.checked)}
              className="w-4 h-4 accent-[#2563EB]"
            />
            <span>Solo stock bajo</span>
          </label>
        </div>

        {/* Opción visible para incluir compatibilidad al tener seleccionado Micas o Fundas */}
        {isCompatFilter && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] px-3.5 py-2.5">
            <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#2563EB] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeCompatibility}
                onChange={(e) => setIncludeCompatibility(e.target.checked)}
                className="w-4 h-4 accent-[#2563EB]"
              />
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Incluir teléfonos compatibles en la búsqueda</span>
            </label>
            <span className="text-xs text-[#6B7280]">
              Ej. escribe un modelo como &quot;iPhone 11&quot;, &quot;Poco X5&quot; o &quot;Pop 9&quot;
            </span>
          </div>
        )}

        {/* Chips de categoría cómodos al tacto */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {['Todas', ...CATEGORIES].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`h-9 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#F9FAFB] text-[#6B7280] border border-[#E5E7EB] hover:bg-[#F3F4F6] hover:text-[#111827]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-sm text-[#6B7280]">
          No se encontraron productos con los filtros actuales.
        </div>
      ) : (
        <>
          {/* Vista Móvil: Tarjetas táctiles */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filtered.map((p) => {
              const isOut = p.stock <= 0;
              const isLow = p.stock > 0 && p.stock <= p.stock_minimo;
              const busy = busyProductId === p.uuid;

              return (
                <article
                  key={p.uuid}
                  className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded-md">
                          {p.codigo}
                        </span>
                        <span className="text-xs font-medium text-[#6B7280] bg-[#F3F4F6] px-2 py-0.5 rounded-md">
                          {p.categoria}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[#111827] mt-1.5 leading-snug">
                        {p.nombre}
                      </h3>
                      {p.codigo_barras && (
                        <p className="text-xs text-[#6B7280] mt-0.5">Barras: {p.codigo_barras}</p>
                      )}
                      {(p.categoria === 'Micas' || p.categoria === 'Fundas') &&
                        p.compatibilidad &&
                        renderCompatibilityBadges(p.compatibilidad)}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-lg font-bold text-[#111827]">
                        {formatCurrency(p.precio_venta)}
                      </p>
                      <p className="text-xs font-semibold text-[#059669]">
                        Margen {formatPercent(p.margen_pct)}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        Costo {formatCurrency(p.costo_iva)}
                      </p>
                    </div>
                  </div>

                  {/* Controles táctiles de Stock y Acciones */}
                  <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy || p.stock <= 0}
                        onClick={() => onAdjustStock(p, -1)}
                        className="w-11 h-11 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] active:bg-[#F3F4F6] flex items-center justify-center text-[#111827] disabled:opacity-40"
                        aria-label={`Restar 1 a ${p.nombre}`}
                      >
                        <Minus className="w-4 h-4" />
                      </button>

                      <div className="min-w-14 text-center">
                        <span
                          className={`text-base font-bold ${
                            isOut
                              ? 'text-[#DC2626]'
                              : isLow
                                ? 'text-[#D97706]'
                                : 'text-[#111827]'
                          }`}
                        >
                          {p.stock}
                        </span>
                        <p className="text-[10px] text-[#6B7280] uppercase">Stock</p>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAdjustStock(p, 1)}
                        className="w-11 h-11 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] active:bg-[#DBEAFE] flex items-center justify-center text-[#2563EB] disabled:opacity-40"
                        aria-label={`Sumar 1 a ${p.nombre}`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenKardex(p)}
                        className="h-11 w-11 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-[#2563EB] inline-flex items-center justify-center"
                        aria-label={`Kardex de ${p.nombre}`}
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditProduct(p)}
                        className="h-11 px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(p)}
                        className="h-11 w-11 rounded-xl border border-red-200 bg-red-50 text-[#DC2626] inline-flex items-center justify-center"
                        aria-label={`Eliminar ${p.nombre}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Vista Escritorio: Tabla limpia */}
          <div className="hidden md:block bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-xs font-bold text-[#6B7280] uppercase tracking-wider">
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Nombre</th>
                    <th className="py-3 px-4">Código de barras</th>
                    <th className="py-3 px-4">Categoría</th>
                    <th className="py-3 px-4 text-right">Costo c/IVA</th>
                    <th className="py-3 px-4 text-right">Margen</th>
                    <th className="py-3 px-4 text-right">Precio venta</th>
                    <th className="py-3 px-4 text-center">Stock</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] text-sm">
                  {filtered.map((p) => {
                    const isOut = p.stock <= 0;
                    const isLow = p.stock > 0 && p.stock <= p.stock_minimo;
                    const busy = busyProductId === p.uuid;

                    return (
                      <tr key={p.uuid} className="hover:bg-[#F9FAFB] transition-colors">
                        <td className="py-3 px-4 font-semibold text-[#2563EB] whitespace-nowrap">
                          {p.codigo}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#111827]">
                          <div>{p.nombre}</div>
                          {(p.categoria === 'Micas' || p.categoria === 'Fundas') &&
                            p.compatibilidad &&
                            renderCompatibilityBadges(p.compatibilidad)}
                        </td>
                        <td className="py-3 px-4 text-[#6B7280] whitespace-nowrap">
                          {p.codigo_barras || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-block text-xs font-medium px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#111827]">
                            {p.categoria}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-[#6B7280] whitespace-nowrap">
                          {formatCurrency(p.costo_iva)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-[#059669] whitespace-nowrap">
                          {formatPercent(p.margen_pct)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#111827] whitespace-nowrap">
                          {formatCurrency(p.precio_venta)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy || p.stock <= 0}
                              onClick={() => onAdjustStock(p, -1)}
                              className="w-7 h-7 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] flex items-center justify-center text-[#111827] disabled:opacity-40 cursor-pointer"
                              title="Restar 1"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span
                              className={`min-w-8 text-center font-bold ${
                                isOut
                                  ? 'text-[#DC2626]'
                                  : isLow
                                    ? 'text-[#D97706]'
                                    : 'text-[#111827]'
                              }`}
                            >
                              {p.stock}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onAdjustStock(p, 1)}
                              className="w-7 h-7 rounded-md border border-[#E5E7EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] flex items-center justify-center text-[#2563EB] disabled:opacity-40 cursor-pointer"
                              title="Sumar 1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenKardex(p)}
                              className="p-2 rounded-lg border border-[#E5E7EB] hover:bg-[#EFF6FF] text-[#2563EB] cursor-pointer"
                              title="Ver Kardex"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditProduct(p)}
                              className="p-2 rounded-lg border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#111827] cursor-pointer"
                              title="Editar producto"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(p)}
                              className="p-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#DC2626] cursor-pointer"
                              title="Eliminar producto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <BarcodeScannerModal
        open={scannerOpen}
        title="Buscar producto con cámara"
        onDetected={(code) => setSearch(code)}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
