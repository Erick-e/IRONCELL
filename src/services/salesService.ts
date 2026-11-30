import { monthStartLocalKey, round2, todayLocalKey, toLocalDateKey } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { DashboardSummary, Product, SaleDetail, SaleWithDetails } from '../types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY antes de continuar.');
  }
  return supabase;
}

function normalizeDetail(row: Record<string, unknown>): SaleDetail {
  const cantidad = Number(row.cantidad ?? 0);
  const costo = Number(row.costo_unitario_iva ?? 0);
  const precio = Number(row.precio_unitario ?? 0);
  const subtotal = Number(row.subtotal ?? round2(precio * cantidad));
  const gananciaLinea =
    row.ganancia_linea !== undefined && row.ganancia_linea !== null
      ? Number(row.ganancia_linea)
      : round2((precio - costo) * cantidad);

  return {
    uuid: String(row.uuid),
    venta_uuid: String(row.venta_uuid),
    producto_uuid: String(row.producto_uuid),
    producto_codigo: String(row.producto_codigo ?? ''),
    producto_nombre: String(row.producto_nombre ?? ''),
    cantidad,
    costo_unitario_iva: costo,
    precio_unitario: precio,
    subtotal,
    ganancia_linea: gananciaLinea,
    is_deleted: Boolean(row.is_deleted),
  };
}

function normalizeSale(row: Record<string, unknown>): SaleWithDetails {
  const rawDetails = Array.isArray(row.detalle_ventas) ? row.detalle_ventas : [];
  const details = rawDetails
    .map((d) => normalizeDetail(d as Record<string, unknown>))
    .filter((d) => !d.is_deleted);

  const total = Number(row.total ?? 0);
  const costoTotal = Number(row.costo_total ?? 0);
  // Ganancia calculada a partir de (Precio de venta - Costo c/IVA) por unidad vendida
  const gananciaCalculada =
    details.length > 0
      ? round2(
          details.reduce(
            (acc, d) => acc + (d.precio_unitario - d.costo_unitario_iva) * d.cantidad,
            0,
          ),
        )
      : round2(Number(row.ganancia_neta ?? total - costoTotal));

  return {
    uuid: String(row.uuid),
    folio: String(row.folio ?? ''),
    fecha: String(row.fecha ?? ''),
    usuario_email: row.usuario_email ? String(row.usuario_email) : null,
    total,
    costo_total: costoTotal,
    ganancia_neta: gananciaCalculada,
    efectivo_recibido: Number(row.efectivo_recibido ?? 0),
    cambio: Number(row.cambio ?? 0),
    metodo_pago: String(row.metodo_pago ?? 'efectivo'),
    notas: row.notas ? String(row.notas) : null,
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
    is_deleted: Boolean(row.is_deleted),
    detalle_ventas: details,
  };
}

export async function fetchSalesWithDetails(): Promise<SaleWithDetails[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('ventas')
    .select(
      `
      *,
      detalle_ventas (
        uuid,
        venta_uuid,
        producto_uuid,
        producto_codigo,
        producto_nombre,
        cantidad,
        costo_unitario_iva,
        precio_unitario,
        subtotal,
        ganancia_linea,
        is_deleted
      )
    `,
    )
    .eq('is_deleted', false)
    .order('fecha', { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(`No se pudo cargar el historial de ventas: ${error.message}`);
  }

  return (data ?? []).map((row) => normalizeSale(row as Record<string, unknown>));
}

export function computeDashboardSummary(
  sales: SaleWithDetails[],
  products: Product[],
): DashboardSummary {
  const today = todayLocalKey();
  const monthPrefix = monthStartLocalKey().slice(0, 7);

  let ventasDia = 0;
  let ventasMes = 0;
  let gananciaDia = 0;
  let gananciaMes = 0;
  let ticketsHoy = 0;

  for (const s of sales) {
    const localDay = toLocalDateKey(s.fecha);
    if (localDay === today) {
      ventasDia += s.total;
      gananciaDia += s.ganancia_neta;
      ticketsHoy += 1;
    }
    if (localDay.slice(0, 7) === monthPrefix) {
      ventasMes += s.total;
      gananciaMes += s.ganancia_neta;
    }
  }

  let valorInventarioCosto = 0;
  let valorInventarioVenta = 0;
  let totalUnidades = 0;
  const alertasStock: Product[] = [];

  for (const p of products) {
    valorInventarioCosto += p.stock * p.costo_iva;
    valorInventarioVenta += p.stock * p.precio_venta;
    totalUnidades += p.stock;
    if (p.stock <= p.stock_minimo) {
      alertasStock.push(p);
    }
  }

  alertasStock.sort((a, b) => a.stock - b.stock || a.nombre.localeCompare(b.nombre));

  return {
    ventasDia: round2(ventasDia),
    ventasMes: round2(ventasMes),
    gananciaDia: round2(gananciaDia),
    gananciaMes: round2(gananciaMes),
    ticketsHoy,
    valorInventarioCosto: round2(valorInventarioCosto),
    valorInventarioVenta: round2(valorInventarioVenta),
    totalProductos: products.length,
    totalUnidades,
    alertasStock,
    ultimasVentas: sales.slice(0, 10),
  };
}
