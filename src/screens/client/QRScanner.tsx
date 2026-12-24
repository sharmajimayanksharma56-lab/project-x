import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, CameraOff, Loader2 } from 'lucide-react';

interface Props {
  onScan: (code: string) => void;
  onClose: () => void;
}

const REGION_ID = 'xcore-qr-reader';

export default function QRScanner({ onScan, onClose }: Props) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    const scanner = new Html5Qrcode(REGION_ID, { verbose: false });
    scannerRef.current = scanner;
    let cancelled = false;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        // Permission is granted, so html5-qrcode's own camera open will not
        // prompt again. Release the probe first so only one stream is live.
        stream.getTracks().forEach((t) => t.stop());
        return scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => { if (!cancelled) onScan(decodedText); },
          () => { /* per-frame miss; ignore */ }
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error && /permission|denied|notallowed/i.test(err.message)
            ? 'Camera permission was denied. Enable it in your browser settings, or use the manual code.'
            : 'Could not start the camera on this device.'
        );
        setStarting(false);
      });

    return () => {
      cancelled = true;
      const s = scannerRef.current;
      if (s) {
        s.stop().then(() => s.clear()).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm px-4">
      <div className="x-panel x-panel-glow w-full max-w-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="font-orbitron tracking-widest text-cyan-300">SCAN QR</div>
          <button onClick={onClose} className="text-cyan-500 hover:text-cyan-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative rounded-lg overflow-hidden border border-cyan-500/30 bg-navy-950">
          <div id={REGION_ID} className="w-full" />
          {!error && starting && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
            </div>
          )}
          {!error && !starting && (
            <div className="pointer-events-none absolute left-0 right-0 h-0.5 bg-cyan-400/80 shadow-cyan-glow-sm animate-scan-line" />
          )}
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 text-rose-300 text-sm bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
            <CameraOff className="w-4 h-4 mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        <p className="mt-4 text-xs text-cyan-600 text-center leading-relaxed">
          Point the camera at the ADMIN's QR code. You can also enter the 6-digit code manually below.
        </p>
      </div>
    </div>
  );
}
