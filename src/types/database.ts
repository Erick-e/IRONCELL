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
  metodo_pago: string;
  notas: string | null;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}

export interface SaleWithDetails extends Sale {
  detalle_ventas: SaleDetail[];
}

export interface DashboardSummary {
  ventasDia: number;
  ventasMes: number;
  gananciaDia: number;
  gananciaMes: number;
  ticketsHoy: number;
  valorInventarioCosto: number;
  valorInventarioVenta: number;
  totalProductos: number;
  totalUnidades: number;
  alertasStock: Product[];
  ultimasVentas: SaleWithDetails[];
}
