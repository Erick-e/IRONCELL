import { useEffect, useRef, useState } from 'react';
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
  const hostRef = useRef<HTMLDivElement>(null);
  const onDetectedRef = useRef(onDetected);
  const onCloseRef = useRef(onClose);
  const [error, setError] = useState<string | null>(null);

  onDetectedRef.current = onDetected;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const host = hostRef.current;
    if (!host) return;

    setError(null);
    let cancelled = false;
    let detected = false;
    let isRunning = false;
    let scanner: Html5Qrcode | null = null;

    // Contenedor imperativo aislado para evitar conflictos de DOM con React al desmontar
    host.innerHTML = '';
    const mountId = `ironcell-qr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const mountEl = document.createElement('div');
    mountEl.id = mountId;
    host.appendChild(mountEl);

    const stopSafely = async () => {
      if (scanner && isRunning) {
        isRunning = false;
        try {
          await scanner.stop();
        } catch {
          // Ya estaba detenido
        }
      }
      // Garantizar liberación de cámara física
      const videos = host.querySelectorAll('video');
      videos.forEach((v) => {
        const stream = v.srcObject as MediaStream | null;
        if (stream) {
          stream.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {
              // ignore
            }
          });
          v.srcObject = null;
        }
      });
    };

    const startScanner = async () => {
      try {
        scanner = new Html5Qrcode(mountId, { verbose: false });
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 240, height: 140 },
          },
          (decodedText) => {
            if (cancelled || detected) return;
            detected = true;
            const clean = decodedText.trim();
            void stopSafely().finally(() => {
              if (cancelled) return;
              window.setTimeout(() => {
                try {
                  onDetectedRef.current(clean);
                } finally {
                  onCloseRef.current();
                }
              }, 30);
            });
          },
          () => {
            // Frame sin código detectado
          },
        );
        if (cancelled) {
          isRunning = true;
          void stopSafely();
        } else {
          isRunning = true;
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? `No se pudo abrir la cámara (${err.message}). Verifica los permisos de cámara.`
              : 'No se pudo acceder a la cámara.',
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      void stopSafely().finally(() => {
        if (hostRef.current) {
          hostRef.current.innerHTML = '';
        }
      });
    };
  }, [open]);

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
            ref={hostRef}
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
