import { monthStartLocalKey, round2, todayLocalKey, toLocalDateKey } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { DashboardSummary, Product, SaleDetail, SaleWithDetails } from '../types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY antes de continuar.');
  }
  return supabase;
}

export interface WebCartItem {
  producto_uuid: string;
  codigo: string;
  nombre: string;
  costo_iva: number;
  precio_venta: number;
  precio_editado: boolean;
  cantidad: number;
  stock_disponible: number;
}

export interface SaleReceipt {
  uuid: string;
  folio: string;
  total: number;
  efectivo_recibido: number;
  cambio: number;
  ganancia_neta: number;
  piezas: number;
}

function generateSaleFolio(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000).toString(16).toUpperCase();
  return `V-${y}${m}${d}-${hh}${mm}${ss}-${rand}`;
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

export async function registerSale(
  items: WebCartItem[],
  efectivoRecibido: number,
  userEmail: string,
): Promise<SaleReceipt> {
  const client = requireClient();
  if (items.length === 0) {
    throw new Error('El carrito está vacío. Agrega al menos un producto.');
  }

  const total = round2(items.reduce((acc, item) => acc + item.precio_venta * item.cantidad, 0));
  const efectivo = round2(efectivoRecibido);
  if (!Number.isFinite(efectivo) || efectivo < total) {
    const faltante = round2(total - (Number.isFinite(efectivo) ? efectivo : 0));
    throw new Error(`Efectivo insuficiente. Faltan $${faltante.toFixed(2)}.`);
  }

  // Verificar stock actualizado en Supabase antes de descontar
  const productIds = items.map((i) => i.producto_uuid);
  const { data: dbProducts, error: stockCheckError } = await client
    .from('productos')
    .select('uuid, nombre, stock, is_deleted')
    .in('uuid', productIds);

  if (stockCheckError) {
    throw new Error(`No se pudo verificar el stock: ${stockCheckError.message}`);
  }

  const stockMap = new Map<string, { nombre: string; stock: number; is_deleted: boolean }>();
  for (const row of dbProducts ?? []) {
    stockMap.set(String(row.uuid), {
      nombre: String(row.nombre ?? ''),
      stock: Number(row.stock ?? 0),
      is_deleted: Boolean(row.is_deleted),
    });
  }

  for (const item of items) {
    if (item.cantidad <= 0) {
      throw new Error(`Cantidad inválida para "${item.nombre}".`);
    }
    if (item.precio_venta < 0) {
      throw new Error(`Precio inválido para "${item.nombre}".`);
    }
    const dbProd = stockMap.get(item.producto_uuid);
    if (!dbProd || dbProd.is_deleted) {
      throw new Error(`El producto "${item.nombre}" ya no existe en el catálogo.`);
    }
    if (item.cantidad > dbProd.stock) {
      throw new Error(
        `Stock insuficiente para "${dbProd.nombre}". Disponible: ${dbProd.stock}, solicitado: ${item.cantidad}.`,
      );
    }
  }

  const cambio = round2(efectivo - total);
  const costoTotal = round2(items.reduce((acc, item) => acc + item.costo_iva * item.cantidad, 0));
  const gananciaNeta = round2(total - costoTotal);
  const folio = generateSaleFolio();
  const ventaUuid = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  // 1. Insertar cabecera de venta
  const { error: saleError } = await client.from('ventas').insert({
    uuid: ventaUuid,
    folio,
    fecha: nowIso,
    usuario_email: userEmail,
    total,
    costo_total: costoTotal,
    ganancia_neta: gananciaNeta,
    efectivo_recibido: efectivo,
    cambio,
    metodo_pago: 'efectivo',
    notas: '',
    is_deleted: false,
  });

  if (saleError) {
    throw new Error(`No se pudo registrar la venta: ${saleError.message}`);
  }

  // 2. Insertar detalle de venta
  const detailRows = items.map((item) => ({
    uuid: crypto.randomUUID(),
    venta_uuid: ventaUuid,
    producto_uuid: item.producto_uuid,
    producto_codigo: item.codigo,
    producto_nombre: item.nombre,
    cantidad: item.cantidad,
    costo_unitario_iva: round2(item.costo_iva),
    precio_unitario: round2(item.precio_venta),
    subtotal: round2(item.precio_venta * item.cantidad),
    ganancia_linea: round2((item.precio_venta - item.costo_iva) * item.cantidad),
    is_deleted: false,
  }));

  const { error: detError } = await client.from('detalle_ventas').insert(detailRows);
  if (detError) {
    throw new Error(`Venta creada, pero falló el detalle: ${detError.message}`);
  }

  // 3. Descontar stock y registrar movimientos
  const movements = [];
  for (const item of items) {
    const currentStock = stockMap.get(item.producto_uuid)!.stock;
    const newStock = currentStock - item.cantidad;
    const { error: updErr } = await client
      .from('productos')
      .update({ stock: newStock })
      .eq('uuid', item.producto_uuid);

    if (updErr) {
      throw new Error(`Error al descontar stock de "${item.nombre}": ${updErr.message}`);
    }

    movements.push({
      uuid: crypto.randomUUID(),
      producto_uuid: item.producto_uuid,
      venta_uuid: ventaUuid,
      tipo: 'salida_venta',
      cantidad_delta: -item.cantidad,
      stock_anterior: currentStock,
      stock_nuevo: newStock,
      motivo: `Venta ${folio} (Web)`,
      usuario_email: userEmail,
      fecha: nowIso,
      is_deleted: false,
    });
  }

  await client.from('movimientos').insert(movements);

  return {
    uuid: ventaUuid,
    folio,
    total,
    efectivo_recibido: efectivo,
    cambio,
    ganancia_neta: gananciaNeta,
    piezas: items.reduce((acc, i) => acc + i.cantidad, 0),
  };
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
