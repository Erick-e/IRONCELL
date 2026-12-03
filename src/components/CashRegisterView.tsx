import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Lock, Unlock } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../lib/format';
import {
  addCashMovement,
  closeCashShift,
  computeLiveShiftStats,
  fetchCashMovements,
  openCashShift,
} from '../services/cashRegisterService';
import type { CashMovement, CashShift, SaleWithDetails } from '../types/database';

interface CashRegisterViewProps {
  shifts: CashShift[];
  sales: SaleWithDetails[];
  userEmail: string;
  onChanged: () => Promise<void>;
}

export function CashRegisterView({
  shifts,
  sales,
  userEmail,
  onChanged,
}: CashRegisterViewProps) {
  const openShift = useMemo(() => shifts.find((s) => s.estado === 'abierto') ?? null, [shifts]);

  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [fondoText, setFondoText] = useState('0.00');
  const [movTipo, setMovTipo] = useState<'salida' | 'entrada'>('salida');
  const [movMonto, setMovMonto] = useState('');
  const [movMotivo, setMovMotivo] = useState('');
  const [contadoText, setContadoText] = useState('');
  const [notasCierre, setNotasCierre] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!openShift) {
      setMovements([]);
      return;
    }
    fetchCashMovements(openShift.uuid)
      .then(setMovements)
      .catch(() => undefined);
  }, [openShift, shifts]);

  const liveStats = useMemo(() => {
    if (!openShift) return null;
    return computeLiveShiftStats(openShift, sales, movements);
  }, [openShift, sales, movements]);

  async function handleOpenShift(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const fondo = Number.parseFloat(fondoText || '0');
    if (!Number.isFinite(fondo) || fondo < 0) {
      setMsg({ type: 'err', text: 'Ingresa un fondo inicial válido.' });
      return;
    }
    setBusy(true);
    try {
      await openCashShift(fondo, userEmail);
      await onChanged();
      setMsg({ type: 'ok', text: 'Turno de caja abierto correctamente.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error al abrir turno.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMovement(e: FormEvent) {
    e.preventDefault();
    if (!openShift) return;
    setMsg(null);
    const amt = Number.parseFloat(movMonto);
    if (!Number.isFinite(amt) || amt <= 0) {
      setMsg({ type: 'err', text: 'Ingresa un monto mayor a $0.00.' });
      return;
    }
    setBusy(true);
    try {
      await addCashMovement(openShift.uuid, movTipo, amt, movMotivo, userEmail);
      setMovMonto('');
      setMovMotivo('');
      const updatedMovs = await fetchCashMovements(openShift.uuid);
      setMovements(updatedMovs);
      await onChanged();
      setMsg({ type: 'ok', text: 'Movimiento de efectivo registrado.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error al registrar movimiento.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseShift(e: FormEvent) {
    e.preventDefault();
    if (!openShift || !liveStats) return;
    setMsg(null);
    const contado = Number.parseFloat(contadoText);
    if (!Number.isFinite(contado) || contado < 0) {
      setMsg({ type: 'err', text: 'Captura el efectivo contado físicamente.' });
      return;
    }
    if (!window.confirm('¿Confirmas el cierre del turno de caja actual?')) return;
    setBusy(true);
    try {
      const closed = await closeCashShift(openShift, liveStats, contado, notasCierre);
      setContadoText('');
      setNotasCierre('');
      await onChanged();
      const dif = closed.diferencia ?? 0;
      const difTxt =
        dif === 0
          ? 'Cuadre exacto'
          : dif > 0
            ? `Sobrante: +${formatCurrency(dif)}`
            : `Faltante: -${formatCurrency(Math.abs(dif))}`;
      setMsg({ type: 'ok', text: `Turno cerrado. ${difTxt}.` });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error al cerrar turno.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#111827]">Corte de Caja</h1>
        <p className="text-sm text-[#6B7280]">
          {openShift
            ? `Turno ABIERTO desde ${formatDateTime(openShift.fecha_apertura)}`
            : 'Sin turno abierto · Captura el fondo inicial para iniciar'}
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-[#ECFDF5] text-[#059669]'
              : 'border-red-200 bg-red-50 text-[#DC2626]'
          }`}
        >
          {msg.text}
        </div>
      )}

      {openShift && liveStats ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs font-semibold uppercase text-[#6B7280]">Fondo Inicial</p>
              <p className="text-2xl font-bold text-[#111827] mt-1">
                {formatCurrency(openShift.fondo_inicial)}
              </p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs font-semibold uppercase text-[#6B7280]">Ventas Efectivo</p>
              <p className="text-2xl font-bold text-[#059669] mt-1">
                {formatCurrency(liveStats.ventasEfectivo)}
              </p>
              <p className="text-xs text-[#6B7280]">{liveStats.tickets} ticket(s) en turno</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <p className="text-xs font-semibold uppercase text-[#6B7280]">Tarj. / Transf.</p>
              <p className="text-2xl font-bold text-[#2563EB] mt-1">
                {formatCurrency(liveStats.ventasTarjeta + liveStats.ventasTransferencia)}
              </p>
              <p className="text-xs text-[#6B7280]">
                T: {formatCurrency(liveStats.ventasTarjeta)} · Tr:{' '}
                {formatCurrency(liveStats.ventasTransferencia)}
              </p>
            </div>
            <div className="bg-white border border-[#2563EB]/40 rounded-xl p-4">
              <p className="text-xs font-semibold uppercase text-[#2563EB]">Efectivo Esperado</p>
              <p className="text-2xl font-bold text-[#111827] mt-1">
                {formatCurrency(liveStats.efectivoEsperado)}
              </p>
              <p className="text-xs text-[#6B7280]">
                +{formatCurrency(liveStats.entradas)} / −{formatCurrency(liveStats.salidas)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Registrar Entrada/Salida */}
            <form
              onSubmit={handleAddMovement}
              className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3"
            >
              <h2 className="text-base font-bold text-[#111827]">
                Entrada / Salida de Efectivo
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMovTipo('salida')}
                  className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    movTipo === 'salida'
                      ? 'bg-red-50 text-[#DC2626] border border-red-300'
                      : 'bg-[#F9FAFB] text-[#6B7280] border border-[#E5E7EB]'
                  }`}
                >
                  <ArrowUpCircle className="w-4 h-4" />
                  <span>Salida / Gasto</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMovTipo('entrada')}
                  className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    movTipo === 'entrada'
                      ? 'bg-[#ECFDF5] text-[#059669] border border-emerald-300'
                      : 'bg-[#F9FAFB] text-[#6B7280] border border-[#E5E7EB]'
                  }`}
                >
                  <ArrowDownCircle className="w-4 h-4" />
                  <span>Entrada</span>
                </button>
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                required
                value={movMonto}
                onChange={(e) => setMovMonto(e.target.value)}
                placeholder="Monto ($)"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] text-sm"
              />
              <input
                type="text"
                required
                value={movMotivo}
                onChange={(e) => setMovMotivo(e.target.value)}
                placeholder="Motivo (ej. pago proveedor, retiro)"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                Registrar movimiento
              </button>

              {movements.length > 0 && (
                <div className="pt-2 border-t border-[#E5E7EB] space-y-1.5 max-h-44 overflow-y-auto">
                  {movements.map((m) => (
                    <div
                      key={m.uuid}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span className="text-[#111827] truncate pr-2">
                        {m.motivo} · <span className="text-[#6B7280]">{formatDateTime(m.fecha)}</span>
                      </span>
                      <span
                        className={`font-bold shrink-0 ${
                          m.tipo === 'salida' ? 'text-[#DC2626]' : 'text-[#059669]'
                        }`}
                      >
                        {m.tipo === 'salida' ? '−' : '+'}
                        {formatCurrency(m.monto)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>

            {/* Cerrar turno */}
            <form
              onSubmit={handleCloseShift}
              className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#059669]" />
                <h2 className="text-base font-bold text-[#111827]">Cerrar Turno y Arqueo</h2>
              </div>
              <p className="text-xs text-[#6B7280]">
                Cuenta el efectivo físico en caja y compáralo contra el esperado (
                <strong>{formatCurrency(liveStats.efectivoEsperado)}</strong>).
              </p>
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                required
                value={contadoText}
                onChange={(e) => setContadoText(e.target.value)}
                placeholder="Efectivo contado físicamente ($)"
                className="w-full h-12 px-3.5 rounded-xl border-2 border-[#2563EB] text-base font-bold"
              />
              <input
                type="text"
                value={notasCierre}
                onChange={(e) => setNotasCierre(e.target.value)}
                placeholder="Notas del cierre (opcional)"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1D5DB] text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                Cerrar Turno de Caja
              </button>
            </form>
          </div>
        </>
      ) : (
        <form
          onSubmit={handleOpenShift}
          className="bg-white border border-[#E5E7EB] rounded-xl p-5 max-w-md space-y-3"
        >
          <div className="flex items-center gap-2">
            <Unlock className="w-4 h-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#111827]">Abrir Nuevo Turno de Caja</h2>
          </div>
          <label className="block text-xs font-semibold text-[#6B7280]">
            Fondo inicial en efectivo ($)
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            required
            value={fondoText}
            onChange={(e) => setFondoText(e.target.value)}
            className="w-full h-12 px-3.5 rounded-xl border border-[#D1D5DB] text-base font-bold"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            Abrir Turno
          </button>
        </form>
      )}

      {/* Historial de Cortes */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB]">
          <h2 className="text-sm font-bold text-[#111827]">Historial de Cortes de Caja</h2>
        </div>
        <div className="divide-y divide-[#E5E7EB]">
          {shifts.length === 0 ? (
            <p className="p-6 text-center text-sm text-[#6B7280]">
              Aún no hay cortes registrados.
            </p>
          ) : (
            shifts.map((s) => (
              <div
                key={s.uuid}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs sm:text-sm"
              >
                <div>
                  <p className="font-semibold text-[#111827]">
                    {formatDateTime(s.fecha_apertura)}
                    {s.fecha_cierre ? ` → ${formatDateTime(s.fecha_cierre)}` : ' (En curso)'}
                  </p>
                  <p className="text-xs text-[#6B7280]">{s.usuario_email || 'Caja'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span>
                    Esperado:{' '}
                    <strong>
                      {formatCurrency(
                        s.estado === 'abierto' && liveStats && openShift?.uuid === s.uuid
                          ? liveStats.efectivoEsperado
                          : s.efectivo_esperado,
                      )}
                    </strong>
                  </span>
                  {s.efectivo_contado !== null && (
                    <span>Contado: <strong>{formatCurrency(s.efectivo_contado)}</strong></span>
                  )}
                  {s.diferencia !== null && (
                    <span
                      className={`font-bold ${
                        s.diferencia < 0
                          ? 'text-[#DC2626]'
                          : s.diferencia > 0
                            ? 'text-[#059669]'
                            : 'text-[#111827]'
                      }`}
                    >
                      {s.diferencia >= 0 ? `+${formatCurrency(s.diferencia)}` : formatCurrency(s.diferencia)}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
