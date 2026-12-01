import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, Flashlight, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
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
  const trackRef = useRef<MediaStreamTrack | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  onDetectedRef.current = onDetected;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const host = hostRef.current;
    if (!host) return;

    setError(null);
    setTorchSupported(false);
    setTorchOn(false);
    trackRef.current = null;

    let cancelled = false;
    let detected = false;
    let isRunning = false;
    let scanner: Html5Qrcode | null = null;
    let fallbackTimer: number | null = null;

    host.innerHTML = '';
    const mountId = `ironcell-qr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const mountEl = document.createElement('div');
    mountEl.id = mountId;
    host.appendChild(mountEl);

    const stopSafely = async () => {
      if (fallbackTimer !== null) {
        window.clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
      if (scanner && isRunning) {
        isRunning = false;
        try {
          await scanner.stop();
        } catch {
          // Ya estaba detenido
        }
      }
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
      trackRef.current = null;
    };

    const handleCodeFound = (rawCode: string) => {
      const clean = rawCode.trim();
      if (!clean || cancelled || detected) return;
      detected = true;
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
    };

    const startInvertedContrastFallback = () => {
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => NativeBarcodeDetector;
        }
      ).BarcodeDetector;
      if (!DetectorCtor) return;

      let detector: NativeBarcodeDetector | null = null;
      try {
        detector = new DetectorCtor({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'],
        });
      } catch {
        return;
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      fallbackTimer = window.setInterval(async () => {
        if (cancelled || detected || !detector) return;
        const video = host.querySelector('video');
        if (!video || video.readyState < 2 || video.videoWidth === 0) return;

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        // 1) Intento directo en canvas + 2) Intento invertido alto contraste (cajas negras/doradas)
        try {
          ctx.filter = 'none';
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const direct = await detector.detect(canvas);
          if (direct.length > 0 && direct[0].rawValue) {
            handleCodeFound(direct[0].rawValue);
            return;
          }

          ctx.filter = 'grayscale(1) invert(1) contrast(2.2)';
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const inverted = await detector.detect(canvas);
          if (inverted.length > 0 && inverted[0].rawValue) {
            handleCodeFound(inverted[0].rawValue);
          }
        } catch {
          // Frame omitido
        }
      }, 350);
    };

    const startScanner = async () => {
      try {
        scanner = new Html5Qrcode(mountId, {
          verbose: false,
          useBarCodeDetectorIfSupported: true,
          formatsToSupport: SUPPORTED_FORMATS,
        });
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 15,
            qrbox: (viewW, viewH) => ({
              width: Math.max(220, Math.floor(viewW * 0.86)),
              height: Math.max(120, Math.floor(viewH * 0.42)),
            }),
            videoConstraints: {
              facingMode: 'environment',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          (decodedText) => handleCodeFound(decodedText),
          () => {
            // Frame sin código detectado
          },
        );
        if (cancelled) {
          isRunning = true;
          void stopSafely();
          return;
        }
        isRunning = true;

        // Detectar soporte de linterna (torch) en el dispositivo
        const video = host.querySelector('video');
        const stream = video?.srcObject as MediaStream | null;
        const videoTrack = stream?.getVideoTracks?.()[0] ?? null;
        if (videoTrack) {
          trackRef.current = videoTrack;
          const caps = (videoTrack.getCapabilities?.() ?? {}) as { torch?: boolean };
          if (caps.torch) {
            setTorchSupported(true);
          }
        }

        startInvertedContrastFallback();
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

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Dispositivo no permitió activar torch
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full max-w-md rounded-2xl border border-[#E5E7EB] overflow-hidden shadow-xl">
        <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-4 h-4 text-[#2563EB] shrink-0" />
            <h3 className="text-sm font-bold text-[#111827] truncate">{title}</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`p-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  torchOn
                    ? 'bg-amber-50 border-amber-300 text-[#D97706]'
                    : 'bg-white border-[#E5E7EB] text-[#6B7280]'
                }`}
                aria-label="Linterna"
                title="Encender / apagar linterna"
              >
                <Flashlight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
              aria-label="Cerrar escáner"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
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
              Apunta la cámara trasera al código de barras (también detecta códigos dorados o blancos sobre fondo oscuro).
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
