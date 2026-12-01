import { useEffect, useId, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

export function BarcodeScannerModal({
  open,
  title = 'Escanear Código de Barras',
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const rawId = useId().replace(/:/g, '');
  const readerId = `ironcell-scanner-${rawId}`;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    let stopped = false;
    let scanner: Html5Qrcode | null = null;

    const startScanner = async () => {
      try {
        scanner = new Html5Qrcode(readerId);
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: { width: 250, height: 150 },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            if (stopped) return;
            stopped = true;
            const clean = decodedText.trim();
            scanner?.stop().catch(() => undefined).finally(() => {
              onDetected(clean);
              onClose();
            });
          },
          () => {
            // Frame sin código detectado (normal)
          },
        );
      } catch (err) {
        if (!stopped) {
          setError(
            err instanceof Error
              ? `No se pudo abrir la cámara (${err.message}). Verifica permisos de cámara en el navegador.`
              : 'No se pudo acceder a la cámara.',
          );
        }
      }
    };

    void startScanner();

    return () => {
      stopped = true;
      if (scanner) {
        scanner
          .stop()
          .then(() => scanner?.clear())
          .catch(() => undefined);
      }
    };
  }, [open, readerId, onDetected, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full max-w-md rounded-2xl border border-[#E5E7EB] overflow-hidden shadow-xl">
        <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#2563EB]" />
            <h3 className="text-sm font-bold text-[#111827]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
            aria-label="Cerrar escáner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div
            id={readerId}
            className="w-full min-h-64 rounded-xl overflow-hidden bg-black/90"
          />

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          ) : (
            <p className="text-xs text-center text-[#6B7280]">
              Apunta la cámara trasera al código de barras o QR del accesorio.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
