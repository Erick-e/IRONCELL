export const CATEGORIES = [
  'Cargadores',
  'Cables',
  'Fundas',
  'Micas',
  'Audífonos',
  'Soportes',
  'Otros',
] as const;

export type ProductCategory = (typeof CATEGORIES)[number];
export type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia' | 'mixto';

export interface Product {
  uuid: string;
  codigo: string;
  nombre: string;
  codigo_barras: string | null;
  categoria: string;
  costo_iva: number;
  margen_pct: number;
  precio_venta: number;
  stock: number;
  stock_minimo: number;
  compatibilidad: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface ProductInput {
  codigo: string;
  nombre: string;
  codigo_barras: string;
  costo_iva: number;
  margen_pct: number;
  precio_venta: number;
  stock: number;
  stock_minimo: number;
  categoria: string;
  compatibilidad: string;
}

export interface SaleDetail {
  uuid: string;
  venta_uuid: string;
  producto_uuid: string;
  producto_codigo: string;
  producto_nombre: string;
  cantidad: number;
  costo_unitario_iva: number;
  precio_unitario: number;
  subtotal: number;
  ganancia_linea: number;
  is_deleted: boolean;
}

export interface Sale {
  uuid: string;
  folio: string;
  fecha: string;
  usuario_email: string | null;
  total: number;
  costo_total: number;
  ganancia_neta: number;
  efectivo_recibido: number;
  cambio: number;
  metodo_pago: PaymentMethod | string;
  pago_efectivo: number;
  pago_tarjeta: number;
  pago_transferencia: number;
  estado: 'completada' | 'devuelta';
  motivo_cancelacion: string | null;
  notas: string | null;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface SaleWithDetails extends Sale {
  detalle_ventas: SaleDetail[];
}

export interface StockMovement {
  uuid: string;
  producto_uuid: string;
  producto_codigo: string;
  producto_nombre: string;
  venta_uuid: string | null;
  tipo: 'entrada' | 'salida_venta' | 'ajuste' | 'devolucion' | string;
  cantidad_delta: number;
  stock_anterior: number;
  stock_nuevo: number;
  motivo: string | null;
  usuario_email: string | null;
  fecha: string;
}

export interface CashShift {
  uuid: string;
  usuario_email: string | null;
  fecha_apertura: string;
  fecha_cierre: string | null;
  fondo_inicial: number;
  ventas_efectivo: number;
  ventas_tarjeta: number;
  ventas_transferencia: number;
  entradas_caja: number;
  salidas_caja: number;
  efectivo_esperado: number;
  efectivo_contado: number | null;
  diferencia: number | null;
  estado: 'abierto' | 'cerrado';
  notas: string | null;
}

export interface CashMovement {
  uuid: string;
  corte_uuid: string;
  tipo: 'entrada' | 'salida';
  monto: number;
  motivo: string;
  usuario_email: string | null;
  fecha: string;
}

export interface DashboardSummary {
  ventasDia: number;
  ventasMes: number;
  gananciaDia: number;
  gananciaMes: number;
  ticketsHoy: number;
  efectivoHoy: number;
  tarjetaHoy: number;
  transferenciaHoy: number;
  valorInventarioCosto: number;
  valorInventarioVenta: number;
  totalProductos: number;
  totalUnidades: number;
  alertasStock: Product[];
  ultimasVentas: SaleWithDetails[];
}
