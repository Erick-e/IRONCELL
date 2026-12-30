import {
  formatCurrency,
  formatDateTime,
  monthStartLocalKey,
  round2,
  todayLocalKey,
  toLocalDateKey,
} from '../lib/format';
import { supabase } from '../lib/supabase';
import type {
  DashboardSummary,
  PaymentMethod,
  Product,
  SaleDetail,
  SaleWithDetails,
} from '../types/database';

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

export interface PaymentPayload {
  metodo_pago: PaymentMethod;
  efectivo_recibido: number;
  pago_tarjeta?: number;
  pago_transferencia?: number;
}

export interface SaleReceipt {
  uuid: string;
  folio: string;
  fecha: string;
  usuario_email: string;
  metodo_pago: PaymentMethod;
  total: number;
  efectivo_recibido: number;
  cambio: number;
  ganancia_neta: number;
  piezas: number;
  items: WebCartItem[];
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

  const metodo = String(row.metodo_pago ?? 'efectivo').toLowerCase();
  let pagoEfectivo = Number(row.pago_efectivo ?? 0);
  let pagoTarjeta = Number(row.pago_tarjeta ?? 0);
  let pagoTransferencia = Number(row.pago_transferencia ?? 0);
  if (pagoEfectivo === 0 && pagoTarjeta === 0 && pagoTransferencia === 0) {
    if (metodo === 'tarjeta') pagoTarjeta = total;
    else if (metodo === 'transferencia') pagoTransferencia = total;
    else pagoEfectivo = total;
  }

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
    metodo_pago: metodo,
    pago_efectivo: pagoEfectivo,
    pago_tarjeta: pagoTarjeta,
    pago_transferencia: pagoTransferencia,
    estado: row.estado === 'devuelta' ? 'devuelta' : 'completada',
    motivo_cancelacion: row.motivo_cancelacion ? String(row.motivo_cancelacion) : null,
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
  payment: PaymentPayload,
  userEmail: string,
  saleDate?: string,
): Promise<SaleReceipt> {
  const client = requireClient();
  if (items.length === 0) {
    throw new Error('El carrito está vacío. Agrega al menos un producto.');
  }

  const total = round2(items.reduce((acc, item) => acc + item.precio_venta * item.cantidad, 0));
  const metodo = payment.metodo_pago;

  let pagoEfectivo = 0;
  let pagoTarjeta = round2(Math.max(0, payment.pago_tarjeta ?? 0));
  let pagoTransferencia = round2(Math.max(0, payment.pago_transferencia ?? 0));
  let efectivoRec = round2(Math.max(0, payment.efectivo_recibido));
  let cambio = 0;

  if (metodo === 'efectivo') {
    if (efectivoRec < total) {
      throw new Error(`Efectivo insuficiente. Faltan ${formatCurrency(round2(total - efectivoRec))}.`);
    }
    pagoEfectivo = total;
    pagoTarjeta = 0;
    pagoTransferencia = 0;
    cambio = round2(efectivoRec - total);
  } else if (metodo === 'tarjeta') {
    pagoTarjeta = total;
    pagoEfectivo = 0;
    pagoTransferencia = 0;
    efectivoRec = 0;
    cambio = 0;
  } else if (metodo === 'transferencia') {
    pagoTransferencia = total;
    pagoEfectivo = 0;
    pagoTarjeta = 0;
    efectivoRec = 0;
    cambio = 0;
  } else {
    const suma = round2(efectivoRec + pagoTarjeta + pagoTransferencia);
    if (suma < total) {
      throw new Error(`Pago mixto insuficiente. Faltan ${formatCurrency(round2(total - suma))}.`);
    }
    if (pagoTarjeta + pagoTransferencia > total) {
      throw new Error('Tarjeta + Transferencia no pueden superar el total.');
    }
    pagoEfectivo = round2(total - pagoTarjeta - pagoTransferencia);
    cambio = round2(Math.max(0, efectivoRec - pagoEfectivo));
  }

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
    if (item.cantidad <= 0 || item.precio_venta < 0) {
      throw new Error(`Cantidad o precio inválido para "${item.nombre}".`);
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

  const costoTotal = round2(items.reduce((acc, item) => acc + item.costo_iva * item.cantidad, 0));
  const gananciaNeta = round2(total - costoTotal);
  const folio = generateSaleFolio();
  const ventaUuid = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  let saleDateIso = nowIso;
  if (saleDate && saleDate.trim()) {
    const clean = saleDate.trim();
    const todayKey = todayLocalKey();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (!match) {
      throw new Error('Fecha inválida. Selecciona una fecha válida.');
    }
    if (clean !== todayKey) {
      const y = Number(match[1]);
      const m = Number(match[2]);
      const d = Number(match[3]);
      saleDateIso = new Date(y, m - 1, d, 12, 0, 0).toISOString();
    }
  }

  const { error: saleError } = await client.from('ventas').insert({
    uuid: ventaUuid,
    folio,
    fecha: saleDateIso,
    usuario_email: userEmail,
    total,
    costo_total: costoTotal,
    ganancia_neta: gananciaNeta,
    efectivo_recibido: efectivoRec,
    cambio,
    metodo_pago: metodo,
    pago_efectivo: pagoEfectivo,
    pago_tarjeta: pagoTarjeta,
    pago_transferencia: pagoTransferencia,
    estado: 'completada',
    motivo_cancelacion: '',
    notas: '',
    is_deleted: false,
  });

  if (saleError) {
    throw new Error(`No se pudo registrar la venta: ${saleError.message}`);
  }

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
    fecha: saleDateIso,
    usuario_email: userEmail,
    metodo_pago: metodo,
    total,
    efectivo_recibido: efectivoRec,
    cambio,
    ganancia_neta: gananciaNeta,
    piezas: items.reduce((acc, i) => acc + i.cantidad, 0),
    items: [...items],
  };
}

export async function cancelSale(
  sale: SaleWithDetails,
  motivo: string,
  userEmail: string,
): Promise<void> {
  const client = requireClient();
  if (sale.estado === 'devuelta') {
    throw new Error('Esta venta ya fue devuelta anteriormente.');
  }
  const cleanReason = motivo.trim() || 'Devolución / garantía';

  const { error: updSaleErr } = await client
    .from('ventas')
    .update({ estado: 'devuelta', motivo_cancelacion: cleanReason })
    .eq('uuid', sale.uuid);

  if (updSaleErr) {
    throw new Error(`No se pudo devolver la venta: ${updSaleErr.message}`);
  }

  const nowIso = new Date().toISOString();
  for (const d of sale.detalle_ventas) {
    const { data: prod } = await client
      .from('productos')
      .select('stock')
      .eq('uuid', d.producto_uuid)
      .maybeSingle();

    if (prod) {
      const oldStk = Number(prod.stock ?? 0);
      const newStk = oldStk + d.cantidad;
      await client.from('productos').update({ stock: newStk }).eq('uuid', d.producto_uuid);
      await client.from('movimientos').insert({
        uuid: crypto.randomUUID(),
        producto_uuid: d.producto_uuid,
        venta_uuid: sale.uuid,
        tipo: 'devolucion',
        cantidad_delta: d.cantidad,
        stock_anterior: oldStk,
        stock_nuevo: newStk,
        motivo: `Devolución ${sale.folio}: ${cleanReason}`,
        usuario_email: userEmail,
        fecha: nowIso,
        is_deleted: false,
      });
    }
  }
}

export function computeTopProducts(
  products: Product[],
  sales: SaleWithDetails[],
  limit = 8,
): Product[] {
  const counts = new Map<string, number>();
  for (const s of sales) {
    if (s.estado === 'devuelta') continue;
    for (const d of s.detalle_ventas) {
      counts.set(d.producto_uuid, (counts.get(d.producto_uuid) ?? 0) + d.cantidad);
    }
  }
  return products
    .filter((p) => p.stock > 0)
    .sort((a, b) => (counts.get(b.uuid) ?? 0) - (counts.get(a.uuid) ?? 0) || a.nombre.localeCompare(b.nombre))
    .slice(0, limit);
}

export function buildWhatsAppTicketUrl(
  folio: string,
  fecha: string,
  metodoPago: string,
  total: number,
  cambio: number,
  lines: { nombre: string; cantidad: number; precio_unitario: number; subtotal: number }[],
): string {
  const itemsText = lines
    .map(
      (l) =>
        `• ${l.cantidad}x ${l.nombre} (${formatCurrency(l.precio_unitario)}) = ${formatCurrency(l.subtotal)}`,
    )
    .join('\n');

  const msg = [
    `*IRONCELL — Comprobante de Compra*`,
    `Folio: ${folio}`,
    `Fecha: ${formatDateTime(fecha)}`,
    `Pago: ${metodoPago.charAt(0).toUpperCase() + metodoPago.slice(1)}`,
    ``,
    itemsText,
    ``,
    `*Total: ${formatCurrency(total)}*`,
    cambio > 0 ? `Cambio: ${formatCurrency(cambio)}` : '',
    `¡Gracias por tu preferencia!`,
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function printWebTicket(
  folio: string,
  fecha: string,
  metodoPago: string,
  total: number,
  efectivo: number,
  cambio: number,
  lines: { nombre: string; cantidad: number; precio_unitario: number; subtotal: number }[],
): void {
  const win = window.open('', '_blank', 'width=360,height=600');
  if (!win) return;
  const rows = lines
    .map(
      (l) =>
        `<tr><td>${l.cantidad}</td><td>${l.nombre}<br/><small>${formatCurrency(l.precio_unitario)}</small></td><td style="text-align:right">${formatCurrency(l.subtotal)}</td></tr>`,
    )
    .join('');

  win.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>Ticket ${folio}</title>
  <style>@page{size:80mm auto;margin:4mm}body{font-family:monospace;max-width:300px;margin:0 auto;font-size:12px;color:#111827}
  h2{text-align:center;margin:0}hr{border:none;border-top:1px dashed #9CA3AF;margin:8px 0}
  table{width:100%;border-collapse:collapse}td{padding:3px 0;vertical-align:top}</style></head>
  <body><h2>IRONCELL</h2><p style="text-align:center;margin:2px 0">Accesorios para Celular</p><hr/>
  <div><b>Folio:</b> ${folio}</div><div><b>Fecha:</b> ${formatDateTime(fecha)}</div><div><b>Pago:</b> ${metodoPago}</div><hr/>
  <table>${rows}</table><hr/>
  <table><tr><td><b>TOTAL</b></td><td style="text-align:right"><b>${formatCurrency(total)}</b></td></tr>
  <tr><td>Efectivo</td><td style="text-align:right">${formatCurrency(efectivo)}</td></tr>
  <tr><td>Cambio</td><td style="text-align:right">${formatCurrency(cambio)}</td></tr></table>
  <hr/><p style="text-align:center">¡Gracias por tu preferencia!</p>
  <script>window.onload=function(){window.print();}</script></body></html>`);
  win.document.close();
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
  let efectivoHoy = 0;
  let tarjetaHoy = 0;
  let transferenciaHoy = 0;

  for (const s of sales) {
    if (s.estado === 'devuelta') continue;
    const localDay = toLocalDateKey(s.fecha);
    if (localDay === today) {
      ventasDia += s.total;
      gananciaDia += s.ganancia_neta;
      ticketsHoy += 1;
      efectivoHoy += s.pago_efectivo;
      tarjetaHoy += s.pago_tarjeta;
      transferenciaHoy += s.pago_transferencia;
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
    efectivoHoy: round2(efectivoHoy),
    tarjetaHoy: round2(tarjetaHoy),
    transferenciaHoy: round2(transferenciaHoy),
    valorInventarioCosto: round2(valorInventarioCosto),
    valorInventarioVenta: round2(valorInventarioVenta),
    totalProductos: products.length,
    totalUnidades,
    alertasStock,
    ultimasVentas: sales.slice(0, 10),
  };
}
