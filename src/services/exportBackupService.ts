import * as XLSX from 'xlsx';
import { formatDateTime } from '../lib/format';
import { supabase } from '../lib/supabase';
import { CATEGORIES, type Product, type SaleWithDetails } from '../types/database';

function fileStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}${m}${d}_${hh}${mm}`;
}

export function exportInventoryXlsx(products: Product[]): void {
  const rows = products.map((p) => ({
    Código: p.codigo,
    Nombre: p.nombre,
    'Código de barras': p.codigo_barras ?? '',
    Categoría: p.categoria,
    Compatibilidad: p.compatibilidad ?? '',
    'Costo c/IVA': p.costo_iva,
    'Margen (%)': p.margen_pct,
    'Precio de venta': p.precio_venta,
    Stock: p.stock,
    'Stock mínimo': p.stock_minimo,
    'Valor Costo': Number((p.stock * p.costo_iva).toFixed(2)),
    'Valor Venta': Number((p.stock * p.precio_venta).toFixed(2)),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Inventario IRONCELL');
  XLSX.writeFile(wb, `IRONCELL_Inventario_${fileStamp()}.xlsx`);
}

export function exportSalesXlsx(sales: SaleWithDetails[]): void {
  const summaryRows = sales.map((s) => ({
    Folio: s.folio,
    Fecha: formatDateTime(s.fecha),
    Usuario: s.usuario_email ?? '',
    Total: s.total,
    'Costo c/IVA': s.costo_total,
    'Ganancia Neta': s.ganancia_neta,
    'Efectivo recibido': s.efectivo_recibido,
    Cambio: s.cambio,
  }));

  const detailRows: Record<string, unknown>[] = [];
  for (const s of sales) {
    const fecha = formatDateTime(s.fecha);
    for (const d of s.detalle_ventas) {
      detailRows.push({
        Folio: s.folio,
        Fecha: fecha,
        Código: d.producto_codigo,
        Producto: d.producto_nombre,
        Cantidad: d.cantidad,
        'Costo Unit. c/IVA': d.costo_unitario_iva,
        'Precio Unit.': d.precio_unitario,
        Subtotal: d.subtotal,
        Ganancia: d.ganancia_linea,
      });
    }
  }

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  const wsDetails = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen de Ventas');
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Detalle de Productos');
  XLSX.writeFile(wb, `IRONCELL_Ventas_${fileStamp()}.xlsx`);
}

export function downloadLocalBackupJson(products: Product[], sales: SaleWithDetails[]): void {
  const payload = {
    app: 'IRONCELL',
    version: 1,
    exported_at: new Date().toISOString(),
    productos: products,
    ventas: sales,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `IRONCELL_Respaldo_${fileStamp()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function restoreInventoryBackupJson(rawText: string): Promise<number> {
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('El archivo seleccionado no es un JSON de respaldo válido.');
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { productos?: unknown }).productos)) {
    throw new Error('El respaldo no contiene una lista válida de productos.');
  }

  const rawProducts = (parsed as { productos: Record<string, unknown>[] }).productos;
  if (rawProducts.length === 0) {
    return 0;
  }

  const rowsToUpsert = rawProducts
    .filter((p) => p && typeof p.codigo === 'string' && typeof p.nombre === 'string')
    .map((p) => {
      const cat = String(p.categoria ?? 'Otros');
      return {
        uuid: typeof p.uuid === 'string' && p.uuid ? p.uuid : crypto.randomUUID(),
        codigo: String(p.codigo).trim().toUpperCase(),
        nombre: String(p.nombre).trim(),
        codigo_barras: p.codigo_barras ? String(p.codigo_barras).trim() : null,
        categoria: CATEGORIES.includes(cat as (typeof CATEGORIES)[number]) ? cat : 'Otros',
        costo_iva: Math.max(0, Number(p.costo_iva ?? 0)),
        margen_pct: Number(p.margen_pct ?? 0),
        precio_venta: Math.max(0, Number(p.precio_venta ?? 0)),
        stock: Math.max(0, Math.trunc(Number(p.stock ?? 0))),
        stock_minimo: Math.max(0, Math.trunc(Number(p.stock_minimo ?? 3))),
        compatibilidad: typeof p.compatibilidad === 'string' ? p.compatibilidad.trim() : '',
        is_deleted: false,
      };
    });

  if (rowsToUpsert.length === 0) {
    throw new Error('No se encontraron productos válidos en el respaldo.');
  }

  const { error } = await supabase.from('productos').upsert(rowsToUpsert, { onConflict: 'uuid' });
  if (error) {
    throw new Error(`No se pudo restaurar el respaldo: ${error.message}`);
  }
  return rowsToUpsert.length;
}
