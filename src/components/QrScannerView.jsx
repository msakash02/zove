import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { validateTicketScan } from '@/services/scannerService';
import {
  playApprovedSound,
  playRejectedSound,
  unlockScanAudio,
} from '@/utils/soundFeedback';

const SCANNER_REGION_ID = 'zova-qr-reader';
const SAME_TOKEN_COOLDOWN_MS = 3500;

/**
 * Mobile-first continuous rear-camera QR scanner using html5-qrcode.
 */
export function QrScannerView({ gateId, onScanComplete }) {
  const [cameraState, setCameraState] = useState('idle'); // idle | starting | active | error
  const [cameraError, setCameraError] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [validating, setValidating] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  const scannerRef = useRef(null);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const lastScanRef = useRef({ token: '', at: 0 });
  const gateIdRef = useRef(gateId);
  const soundEnabledRef = useRef(soundEnabled);
  const onScanCompleteRef = useRef(onScanComplete);

  useEffect(() => {
    gateIdRef.current = gateId;
  }, [gateId]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onScanCompleteRef.current = onScanComplete;
  }, [onScanComplete]);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) return;

    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Ignore stop errors during cleanup
    }

    try {
      instance.clear();
    } catch {
      // Ignore clear errors during cleanup
    }
  }, []);

  const handleDecodedToken = useCallback(async (decodedText) => {
    const token = (decodedText || '').trim();
    if (!token) return;

    if (inFlightRef.current) return;

    const now = Date.now();
    if (
      token === lastScanRef.current.token &&
      now - lastScanRef.current.at < SAME_TOKEN_COOLDOWN_MS
    ) {
      return;
    }

    inFlightRef.current = true;
    lastScanRef.current = { token, at: now };
    if (mountedRef.current) {
      setValidating(true);
    }

    try {
      const result = await validateTicketScan({
        qrToken: token,
        eventCode: 'NY27',
        gateId: gateIdRef.current,
      });

      if (!mountedRef.current) return;

      setScanResult(result);

      if (soundEnabledRef.current) {
        if (result?.status === 'APPROVED') {
          playApprovedSound();
        } else {
          playRejectedSound();
        }
      }

      if (onScanCompleteRef.current) {
        onScanCompleteRef.current(result);
      }
    } catch (err) {
      if (!mountedRef.current) return;

      setScanResult({
        status: 'ERROR',
        ticket_number: null,
        message: err instanceof Error ? err.message : 'Network error validating ticket.',
        scanned_at: new Date().toISOString(),
      });

      if (soundEnabledRef.current) {
        playRejectedSound();
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setValidating(false);
      }
    }
  }, []);

  const startCamera = useCallback(async () => {
    await unlockScanAudio();

    if (mountedRef.current) {
      setCameraError('');
      setCameraState('starting');
    }

    await stopCamera();

    try {
      const html5QrCode = new Html5Qrcode(SCANNER_REGION_ID, { verbose: false });
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          aspectRatio: 1.0,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(180, Math.min(260, Math.floor(minEdge * 0.72)));
            return { width: size, height: size };
          },
        },
        (decodedText) => {
          handleDecodedToken(decodedText);
        },
        () => {
          // Ignore per-frame decode misses for smooth continuous scanning
        }
      );

      if (mountedRef.current) {
        setCameraState('active');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const rawMessage = err instanceof Error ? err.message : String(err);
      const isPermissionDenied = /permission|NotAllowedError/i.test(rawMessage);
      setCameraState('error');
      setCameraError(
        isPermissionDenied
          ? 'Camera permission was denied. Allow camera access in your browser settings, then tap Restart Camera.'
          : `Unable to start rear camera (${rawMessage}). Ensure you are on HTTPS or localhost.`
      );
    }
  }, [handleDecodedToken, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const handleResetResult = () => {
    lastScanRef.current = { token: '', at: 0 };
    setScanResult(null);
  };

  const isApproved = scanResult?.status === 'APPROVED';

  return (
    <div className="space-y-4">
      {/* Controls Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        {cameraState === 'idle' || cameraState === 'error' ? (
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={startCamera}
            className="flex-1"
          >
            <Camera className="h-5 w-5" />
            {cameraState === 'error' ? 'Retry Camera' : 'Start Rear Camera'}
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={startCamera}
            disabled={cameraState === 'starting'}
            className="flex-1"
          >
            <RefreshCw
              className={`h-4 w-4 text-[#D4AF37] ${cameraState === 'starting' ? 'animate-spin' : ''}`}
            />
            Restart Camera
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={async () => {
            await unlockScanAudio();
            setSoundEnabled((prev) => !prev);
          }}
          aria-label={soundEnabled ? 'Mute scan sounds' : 'Enable scan sounds'}
        >
          {soundEnabled ? (
            <Volume2 className="h-5 w-5 text-[#D4AF37]" />
          ) : (
            <VolumeX className="h-5 w-5 text-[#A6A6A6]" />
          )}
          <span className="text-xs">{soundEnabled ? 'Sound On' : 'Muted'}</span>
        </Button>
      </div>

      {/* High-Contrast Scan Feedback Screen (Green Approved / Red Rejected) */}
      {scanResult ? (
        <div
          role="status"
          aria-live="assertive"
          className={`rounded-2xl border-2 p-5 text-white shadow-lg ${
            isApproved
              ? 'border-green-300 bg-[#16A34A]'
              : 'border-red-300 bg-[#DC2626]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {isApproved ? (
                <CheckCircle2 className="h-9 w-9 shrink-0 text-white" />
              ) : scanResult.status === 'ALREADY_USED' ? (
                <ShieldAlert className="h-9 w-9 shrink-0 text-white" />
              ) : (
                <XCircle className="h-9 w-9 shrink-0 text-white" />
              )}
              <div>
                <p className="text-xs font-bold tracking-wider uppercase opacity-90">
                  {scanResult.status.replaceAll('_', ' ')}
                </p>
                <p className="text-xl font-extrabold leading-tight sm:text-2xl">
                  {scanResult.message}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-black/25 p-3 text-sm">
            <div>
              <p className="text-xs opacity-80">Ticket Number</p>
              <p className="font-mono text-lg font-bold">
                {scanResult.ticket_number || 'UNKNOWN'}
              </p>
            </div>
            <div>
              <p className="text-xs opacity-80">Category</p>
              <p className="font-semibold">{scanResult.category || '—'}</p>
            </div>
            {scanResult.used_at && !isApproved ? (
              <div className="col-span-2 border-t border-white/20 pt-2 text-xs">
                Previously scanned at{' '}
                <span className="font-semibold">
                  {new Date(scanResult.used_at).toLocaleTimeString()}
                </span>
                {scanResult.used_gate ? ` (${scanResult.used_gate})` : ''}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleResetResult}
            className="mt-3 min-h-10 w-full rounded-xl bg-black/30 px-4 py-2 text-xs font-semibold text-white hover:bg-black/45"
          >
            Ready for Next Scan
          </button>
        </div>
      ) : null}

      {/* Camera Viewfinder */}
      <div className="relative overflow-hidden rounded-2xl border border-[#434240] bg-[#030302]">
        <div id={SCANNER_REGION_ID} className="min-h-[280px] w-full" />

        {cameraState === 'idle' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <Camera className="h-10 w-10 text-[#D4AF37]" />
            <p className="mt-3 text-sm font-semibold text-white">
              Rear Camera Ready
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#A6A6A6]">
              Tap &ldquo;Start Rear Camera&rdquo; above to grant camera permission and begin
              continuous gate scanning.
            </p>
          </div>
        ) : null}

        {cameraState === 'starting' ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#030302]/90 p-6 text-center">
            <p className="text-sm font-medium text-white">Starting rear camera...</p>
          </div>
        ) : null}

        {validating ? (
          <div className="absolute right-3 bottom-3 rounded-lg bg-[#0C1015]/90 px-3 py-1.5 text-xs font-semibold text-[#E6C15A]">
            Validating...
          </div>
        ) : null}
      </div>

      {cameraError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-600/15 p-3.5 text-xs leading-relaxed text-red-200"
        >
          {cameraError}
        </div>
      ) : null}
    </div>
  );
}
