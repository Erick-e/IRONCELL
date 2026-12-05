import { detectCompatibleModels } from '../lib/compatibilityRules';
import { round2 } from '../lib/format';
import { supabase } from '../lib/supabase';
import { CATEGORIES, type Product, type ProductInput, type StockMovement } from '../types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY antes de continuar.');
  }
  return supabase;
}

function normalizeProduct(row: Record<string, unknown>): Product {
  return {
    uuid: String(row.uuid),
    codigo: String(row.codigo ?? ''),
    nombre: String(row.nombre ?? ''),
    codigo_barras: row.codigo_barras ? String(row.codigo_barras) : null,
    categoria: String(row.categoria ?? 'Otros'),
    costo_iva: Number(row.costo_iva ?? 0),
    margen_pct: Number(row.margen_pct ?? 0),
    precio_venta: Number(row.precio_venta ?? 0),
    stock: Number(row.stock ?? 0),
    stock_minimo: Number(row.stock_minimo ?? 3),
    compatibilidad: row.compatibilidad ? String(row.compatibilidad) : '',
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
    is_deleted: Boolean(row.is_deleted),
  };
}

export async function fetchProducts(): Promise<Product[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('productos')
    .select('*')
    .eq('is_deleted', false)
    .order('nombre', { ascending: true });

  if (error) {
    throw new Error(`No se pudo cargar el inventario: ${error.message}`);
  }
  return (data ?? []).map((row) => normalizeProduct(row as Record<string, unknown>));
}

export function generateNextCode(existingProducts: Product[], prefix = 'IRC'): string {
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxNum = 0;
  const used = new Set<string>();
  for (const p of existingProducts) {
    const clean = p.codigo.trim().toUpperCase();
    used.add(clean);
    const match = clean.match(regex);
    if (match) {
      maxNum = Math.max(maxNum, Number.parseInt(match[1], 10));
    }
  }
  let next = maxNum + 1;
  while (used.has(`${prefix}-${String(next).padStart(4, '0')}`)) {
    next += 1;
  }
  return `${prefix}-${String(next).padStart(4, '0')}`;
}

function validateInput(input: ProductInput) {
  const codigo = input.codigo.trim().toUpperCase();
  const nombre = input.nombre.trim();
  const codigoBarras = input.codigo_barras.trim();
  const categoria = CATEGORIES.includes(input.categoria as (typeof CATEGORIES)[number])
    ? input.categoria
    : 'Otros';
  const costoIva = round2(input.costo_iva);
  const margenPct = round2(input.margen_pct);
  const precioVenta = round2(input.precio_venta);
  const stock = Math.trunc(input.stock);
  const stockMinimo = Math.trunc(input.stock_minimo);
  let compatibilidad =
    categoria === 'Micas' || categoria === 'Fundas'
      ? input.compatibilidad
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .join(', ')
      : '';
  if (!compatibilidad && (categoria === 'Micas' || categoria === 'Fundas')) {
    compatibilidad = detectCompatibleModels(nombre, categoria).join(', ');
  }

  if (!codigo) throw new Error('El campo Código es obligatorio.');
  if (!nombre) throw new Error('El campo Nombre es obligatorio.');
  if (!Number.isFinite(costoIva) || costoIva < 0) throw new Error('Costo c/IVA no puede ser negativo.');
  if (!Number.isFinite(precioVenta) || precioVenta < 0) throw new Error('Precio de venta no puede ser negativo.');
  if (!Number.isFinite(stock) || stock < 0) throw new Error('Stock no puede ser negativo.');
  if (!Number.isFinite(stockMinimo) || stockMinimo < 0) throw new Error('Stock mínimo no puede ser negativo.');

  return {
    codigo,
    nombre,
    codigo_barras: codigoBarras || null,
    categoria,
    costo_iva: costoIva,
    margen_pct: Number.isFinite(margenPct) ? margenPct : 0,
    precio_venta: precioVenta,
    stock,
    stock_minimo: stockMinimo,
    compatibilidad,
  };
}

export async function createProduct(input: ProductInput, userEmail: string): Promise<Product> {
  const client = requireClient();
  const payload = validateInput(input);

  const { data, error } = await client
    .from('productos')
    .insert({ ...payload, is_deleted: false })
    .select()
    .single();

  if (error) {
    throw new Error(`No se pudo registrar el producto: ${error.message}`);
  }

  const created = normalizeProduct(data as Record<string, unknown>);
  if (created.stock > 0) {
    await client.from('movimientos').insert({
      producto_uuid: created.uuid,
      venta_uuid: null,
      tipo: 'entrada',
      cantidad_delta: created.stock,
      stock_anterior: 0,
      stock_nuevo: created.stock,
      motivo: 'Stock inicial (Web)',
      usuario_email: userEmail,
    });
  }
  return created;
}

export async function updateProduct(
  productUuid: string,
  previousProduct: Product,
  input: ProductInput,
  userEmail: string,
): Promise<Product> {
  const client = requireClient();
  const payload = validateInput(input);

  const { data, error } = await client
    .from('productos')
    .update(payload)
    .eq('uuid', productUuid)
    .select()
    .single();

  if (error) {
    throw new Error(`No se pudo actualizar el producto: ${error.message}`);
  }

  const updated = normalizeProduct(data as Record<string, unknown>);
  const delta = updated.stock - previousProduct.stock;
  if (delta !== 0) {
    await client.from('movimientos').insert({
      producto_uuid: updated.uuid,
      venta_uuid: null,
      tipo: delta > 0 ? 'entrada' : 'ajuste',
      cantidad_delta: delta,
      stock_anterior: previousProduct.stock,
      stock_nuevo: updated.stock,
      motivo: 'Edición de inventario (Web)',
      usuario_email: userEmail,
    });
  }
  return updated;
}

export async function adjustProductStock(
  product: Product,
  delta: number,
  userEmail: string,
  motivo = 'Ajuste rápido móvil/web',
): Promise<Product> {
  const client = requireClient();
  const newStock = product.stock + delta;
  if (newStock < 0) {
    throw new Error('El stock no puede quedar por debajo de 0.');
  }

  const { data, error } = await client
    .from('productos')
    .update({ stock: newStock })
    .eq('uuid', product.uuid)
    .select()
    .single();

  if (error) {
    throw new Error(`No se pudo ajustar el stock: ${error.message}`);
  }

  const updated = normalizeProduct(data as Record<string, unknown>);
  await client.from('movimientos').insert({
    producto_uuid: product.uuid,
    venta_uuid: null,
    tipo: delta > 0 ? 'entrada' : 'ajuste',
    cantidad_delta: delta,
    stock_anterior: product.stock,
    stock_nuevo: newStock,
    motivo,
    usuario_email: userEmail,
  });

  return updated;
}

export async function softDeleteProduct(productUuid: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('productos')
    .update({ is_deleted: true })
    .eq('uuid', productUuid);

  if (error) {
    throw new Error(`No se pudo eliminar el producto: ${error.message}`);
  }
}

export async function fetchMovements(productUuid?: string, limit = 200): Promise<StockMovement[]> {
  const client = requireClient();
  let query = client
    .from('movimientos')
    .select(
      `
      uuid, producto_uuid, venta_uuid, tipo, cantidad_delta,
      stock_anterior, stock_nuevo, motivo, usuario_email, fecha,
      productos ( codigo, nombre )
    `,
    )
    .eq('is_deleted', false)
    .order('fecha', { ascending: false })
    .limit(limit);

  if (productUuid) {
    query = query.eq('producto_uuid', productUuid);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`No se pudo cargar el kardex: ${error.message}`);
  }

  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const prod = (Array.isArray(r.productos) ? r.productos[0] : r.productos) as
      | Record<string, unknown>
      | null
      | undefined;
    return {
      uuid: String(r.uuid),
      producto_uuid: String(r.producto_uuid),
      producto_codigo: prod?.codigo ? String(prod.codigo) : '—',
      producto_nombre: prod?.nombre ? String(prod.nombre) : '—',
      venta_uuid: r.venta_uuid ? String(r.venta_uuid) : null,
      tipo: String(r.tipo ?? 'ajuste'),
      cantidad_delta: Number(r.cantidad_delta ?? 0),
      stock_anterior: Number(r.stock_anterior ?? 0),
      stock_nuevo: Number(r.stock_nuevo ?? 0),
      motivo: r.motivo ? String(r.motivo) : null,
      usuario_email: r.usuario_email ? String(r.usuario_email) : null,
      fecha: String(r.fecha ?? ''),
    };
  });
}
