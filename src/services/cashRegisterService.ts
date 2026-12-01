import { round2 } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { CashMovement, CashShift, SaleWithDetails } from '../types/database';

function requireClient() {
  if (!supabase) throw new Error('Supabase no configurado.');
  return supabase;
}

function normalizeShift(r: Record<string, unknown>): CashShift {
  return {
    uuid: String(r.uuid),
    usuario_email: r.usuario_email ? String(r.usuario_email) : null,
    fecha_apertura: String(r.fecha_apertura ?? ''),
    fecha_cierre: r.fecha_cierre ? String(r.fecha_cierre) : null,
    fondo_inicial: Number(r.fondo_inicial ?? 0),
    ventas_efectivo: Number(r.ventas_efectivo ?? 0),
    ventas_tarjeta: Number(r.ventas_tarjeta ?? 0),
    ventas_transferencia: Number(r.ventas_transferencia ?? 0),
    entradas_caja: Number(r.entradas_caja ?? 0),
    salidas_caja: Number(r.salidas_caja ?? 0),
    efectivo_esperado: Number(r.efectivo_esperado ?? 0),
    efectivo_contado: r.efectivo_contado !== null && r.efectivo_contado !== undefined ? Number(r.efectivo_contado) : null,
    diferencia: r.diferencia !== null && r.diferencia !== undefined ? Number(r.diferencia) : null,
    estado: r.estado === 'cerrado' ? 'cerrado' : 'abierto',
    notas: r.notas ? String(r.notas) : null,
  };
}

export async function fetchCashShifts(): Promise<CashShift[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('cortes_caja')
    .select('*')
    .eq('is_deleted', false)
    .order('fecha_apertura', { ascending: false })
    .limit(30);

  if (error) throw new Error(`No se pudieron cargar los cortes de caja: ${error.message}`);
  return (data ?? []).map((r) => normalizeShift(r as Record<string, unknown>));
}

export async function fetchCashMovements(corteUuid: string): Promise<CashMovement[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('movimientos_caja')
    .select('*')
    .eq('corte_uuid', corteUuid)
    .eq('is_deleted', false)
    .order('fecha', { ascending: false });

  if (error) throw new Error(`No se pudieron cargar movimientos de caja: ${error.message}`);
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      uuid: String(r.uuid),
      corte_uuid: String(r.corte_uuid),
      tipo: r.tipo === 'entrada' ? 'entrada' : 'salida',
      monto: Number(r.monto ?? 0),
      motivo: String(r.motivo ?? ''),
      usuario_email: r.usuario_email ? String(r.usuario_email) : null,
      fecha: String(r.fecha ?? ''),
    };
  });
}

export async function openCashShift(fondoInicial: number, userEmail: string): Promise<CashShift> {
  const client = requireClient();
  const fondo = round2(Math.max(0, fondoInicial));
  const { data, error } = await client
    .from('cortes_caja')
    .insert({
      uuid: crypto.randomUUID(),
      usuario_email: userEmail,
      fondo_inicial: fondo,
      efectivo_esperado: fondo,
      estado: 'abierto',
      is_deleted: false,
    })
    .select()
    .single();

  if (error) throw new Error(`No se pudo abrir el turno: ${error.message}`);
  return normalizeShift(data as Record<string, unknown>);
}

export async function addCashMovement(
  corteUuid: string,
  tipo: 'entrada' | 'salida',
  monto: number,
  motivo: string,
  userEmail: string,
): Promise<void> {
  const client = requireClient();
  const amt = round2(monto);
  if (!Number.isFinite(amt) || amt <= 0) throw new Error('El monto debe ser mayor a $0.00.');
  if (!motivo.trim()) throw new Error('Ingresa el motivo del movimiento.');

  const { error } = await client.from('movimientos_caja').insert({
    uuid: crypto.randomUUID(),
    corte_uuid: corteUuid,
    tipo,
    monto: amt,
    motivo: motivo.trim(),
    usuario_email: userEmail,
    is_deleted: false,
  });

  if (error) throw new Error(`No se pudo registrar el movimiento: ${error.message}`);
}

export function computeLiveShiftStats(
  shift: CashShift,
  sales: SaleWithDetails[],
  movements: CashMovement[],
) {
  const startMs = new Date(shift.fecha_apertura).getTime();
  const endMs = shift.fecha_cierre ? new Date(shift.fecha_cierre).getTime() : Number.POSITIVE_INFINITY;

  let ventasEfectivo = 0;
  let ventasTarjeta = 0;
  let ventasTransferencia = 0;
  let tickets = 0;

  for (const s of sales) {
    if (s.estado === 'devuelta') continue;
    const ms = new Date(s.fecha).getTime();
    if (ms >= startMs && ms <= endMs) {
      ventasEfectivo += s.pago_efectivo;
      ventasTarjeta += s.pago_tarjeta;
      ventasTransferencia += s.pago_transferencia;
      tickets += 1;
    }
  }

  let entradas = 0;
  let salidas = 0;
  for (const m of movements) {
    if (m.tipo === 'entrada') entradas += m.monto;
    else salidas += m.monto;
  }

  const efectivoEsperado = round2(shift.fondo_inicial + ventasEfectivo + entradas - salidas);
  return {
    ventasEfectivo: round2(ventasEfectivo),
    ventasTarjeta: round2(ventasTarjeta),
    ventasTransferencia: round2(ventasTransferencia),
    entradas: round2(entradas),
    salidas: round2(salidas),
    efectivoEsperado,
    tickets,
  };
}

export async function closeCashShift(
  shift: CashShift,
  stats: ReturnType<typeof computeLiveShiftStats>,
  efectivoContado: number,
  notas: string,
): Promise<CashShift> {
  const client = requireClient();
  const contado = round2(Math.max(0, efectivoContado));
  const diferencia = round2(contado - stats.efectivoEsperado);

  const { data, error } = await client
    .from('cortes_caja')
    .update({
      fecha_cierre: new Date().toISOString(),
      ventas_efectivo: stats.ventasEfectivo,
      ventas_tarjeta: stats.ventasTarjeta,
      ventas_transferencia: stats.ventasTransferencia,
      entradas_caja: stats.entradas,
      salidas_caja: stats.salidas,
      efectivo_esperado: stats.efectivoEsperado,
      efectivo_contado: contado,
      diferencia,
      estado: 'cerrado',
      notas: notas.trim(),
    })
    .eq('uuid', shift.uuid)
    .select()
    .single();

  if (error) throw new Error(`No se pudo cerrar el turno: ${error.message}`);
  return normalizeShift(data as Record<string, unknown>);
}
