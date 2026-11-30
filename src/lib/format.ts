const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return currencyFormatter.format(safe);
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(1)}%`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16);
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toLocalDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayLocalKey(): string {
  return toLocalDateKey(new Date().toISOString());
}

export function monthStartLocalKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

export function daysAgoLocalKey(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalDateKey(d.toISOString());
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calcPriceFromMargin(costoIva: number, margenPct: number): number {
  const safeCost = Math.max(0, Number.isFinite(costoIva) ? costoIva : 0);
  const safeMargin = Number.isFinite(margenPct) ? margenPct : 0;
  return round2(safeCost * (1 + safeMargin / 100));
}

export function calcMarginFromPrice(costoIva: number, precioVenta: number): number {
  const cost = Number.isFinite(costoIva) ? costoIva : 0;
  const price = Number.isFinite(precioVenta) ? precioVenta : 0;
  if (cost <= 0) return 0;
  return round2(((price - cost) / cost) * 100);
}
