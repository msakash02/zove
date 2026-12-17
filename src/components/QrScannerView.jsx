import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CheckCircle2,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { validateTicketScan } from '@/services/scannerService';
import {
  playApprovedSound,
  playRejectedSound,
  unlockScanAudio,
} from '@/utils/soundFeedback';

const SCANNER_REGION_ID = 'zova-qr-reader';
const SAME_TOKEN_COOLDOWN_MS = 3500;
const GATE_OPTIONS = ['GATE-A', 'GATE-B', 'VIP-GATE', 'ADMIN-DESK'];

/**
 * Full-screen mobile slide-up scanner matching reference sheet:
 * - Top half: Close (X), Gate selector, and full Green/Red scan status display.
 * - Bottom half: Rounded black live rear-camera viewfinder + shutter controls.
 */
export function QrScannerView({ initialGateId = 'GATE-A', onClose, closeLabel = 'Close scanner' }) {
  const [gateId, setGateId] = useState(initialGateId);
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

  useEffect(() => {
    gateIdRef.current = gateId;
  }, [gateId]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    scannerRef.current = null;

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
    if (!token || inFlightRef.current) return;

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
    } catch (err) {
      if (!mountedRef.current) return;

      setScanResult({
        status: 'ERROR',
        ticket_number: null,
        message: err instanceof Error ? err.message : 'Unable to validate ticket.',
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
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(170, Math.min(240, Math.floor(minEdge * 0.68)));
            return { width: size, height: size };
          },
        },
        (decodedText) => {
          handleDecodedToken(decodedText);
        },
        () => {}
      );

      if (!mountedRef.current) {
        await html5QrCode.stop().catch(() => {});
        html5QrCode.clear();
        return;
      }

      setCameraState('active');
    } catch (err) {
      if (!mountedRef.current) return;
      const rawMessage = err instanceof Error ? err.message : String(err);
      const denied = /permission|NotAllowedError/i.test(rawMessage);
      setCameraState('error');
      setCameraError(
        denied
          ? 'Camera permission denied. Allow camera access and tap the center button.'
          : `Camera unavailable (${rawMessage}).`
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

  const clearNotice = () => {
    lastScanRef.current = { token: '', at: 0 };
    setScanResult(null);
  };

  const handleCloseClick = async () => {
    await stopCamera();
    if (onClose) onClose();
  };

  const isApproved = scanResult?.status === 'APPROVED';
  const topSurfaceClass = !scanResult
    ? 'bg-[#EAE9E4] text-[#111315]'
    : isApproved
      ? 'bg-[#16A34A] text-white'
      : 'bg-[#DC2626] text-white';

  return (
    <div className={`flex h-full flex-col transition-colors duration-200 ${topSurfaceClass}`}>
      {/* TOP HALF: Close Button, Title, Gate Pill & Scan Status Notice */}
      <div className="flex min-h-[36%] flex-col justify-between px-4 pt-4 pb-4">
        {/* Top Sheet Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCloseClick}
            aria-label={closeLabel}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              scanResult
                ? 'bg-black/20 text-white hover:bg-black/30'
                : 'bg-black/8 text-[#111315] hover:bg-black/15'
            }`}
          >
            <X className="h-5 w-5" />
          </button>

          <span className="text-sm font-bold tracking-tight">
            {scanResult ? (isApproved ? 'Entry Approved' : 'Entry Blocked') : 'Scanner'}
          </span>

          <div
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
              scanResult ? 'bg-black/20 text-white' : 'bg-white text-[#111315]'
            }`}
          >
            <MapPin className="h-3 w-3" />
            <select
              aria-label="Select entry gate"
              value={gateId}
              onChange={(event) => setGateId(event.target.value)}
              className="bg-transparent text-xs font-bold focus:outline-none"
            >
              {GATE_OPTIONS.map((gate) => (
                <option key={gate} value={gate} className="bg-white text-[#111315]">
                  {gate}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Center Status Display in Top Half */}
        <div className="my-auto flex flex-col items-center justify-center py-3 text-center">
          {!scanResult ? (
            <>
              <p className="text-xs font-semibold tracking-wider text-[#5E5D58] uppercase">
                ECLIPSE 2027 &bull; {gateId}
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#111315]">
                {validating
                  ? 'Validating Pass...'
                  : cameraState === 'active'
                    ? 'Ready to Scan'
                    : 'Camera Paused'}
              </h2>
              <p className="mt-1 max-w-xs text-xs text-[#5E5D58]">
                {cameraError
                  ? cameraError
                  : cameraState === 'active'
                    ? 'Align guest QR inside the frame below.'
                    : 'Tap the white shutter button below to open rear camera.'}
              </p>
            </>
          ) : (
            <div onClick={clearNotice} className="w-full cursor-pointer space-y-1.5 px-2">
              <div className="flex items-center justify-center gap-2">
                {isApproved ? (
                  <CheckCircle2 className="h-8 w-8 shrink-0" />
                ) : scanResult.status === 'ALREADY_USED' ? (
                  <ShieldAlert className="h-8 w-8 shrink-0" />
                ) : (
                  <XCircle className="h-8 w-8 shrink-0" />
                )}
                <span className="text-2xl font-extrabold tracking-tight uppercase">
                  {isApproved
                    ? 'APPROVED'
                    : scanResult.status === 'ALREADY_USED'
                      ? 'ALREADY USED'
                      : scanResult.status}
                </span>
              </div>

              <p className="font-mono text-xl font-bold tracking-wide">
                {scanResult.ticket_number || 'UNKNOWN QR'}
              </p>

              <p className="text-xs font-medium opacity-95">
                {scanResult.category ? `${scanResult.category} • ` : ''}
                {scanResult.message}
                {scanResult.used_at && !isApproved
                  ? ` (First used ${new Date(scanResult.used_at).toLocaleTimeString()})`
                  : ''}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM HALF: Rounded Black Camera Container + Shutter Control Bar */}
      <div className="relative flex flex-1 flex-col overflow-hidden rounded-t-[32px] bg-[#050505]">
        {/* Live Camera Viewfinder */}
        <div className="relative flex-1 overflow-hidden">
          <div id={SCANNER_REGION_ID} className="h-full w-full" />

          {cameraState === 'idle' || cameraState === 'error' ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <Camera className="h-9 w-9 text-white/45" />
              <p className="mt-2 text-xs font-medium text-white/60">
                {cameraState === 'error' ? 'Tap white button to retry' : 'Tap white button to start'}
              </p>
            </div>
          ) : null}

          {cameraState === 'starting' ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80">
              <p className="text-xs font-semibold text-white">Starting rear camera...</p>
            </div>
          ) : null}
        </div>

        {/* Bottom 3-Button Camera Control Strip (lifted cleanly above iOS Safari bottom bar) */}
        <div className="flex items-center justify-between px-8 pt-3 pb-[max(2.75rem,calc(env(safe-area-inset-bottom)+1.5rem))]">
          {/* Left: Sound Toggle */}
          <button
            type="button"
            onClick={async () => {
              await unlockScanAudio();
              setSoundEnabled((prev) => !prev);
            }}
            aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-white/60" />}
          </button>

          {/* Center: White Ring Camera Start / Restart Shutter Button */}
          <button
            type="button"
            onClick={startCamera}
            disabled={cameraState === 'starting'}
            aria-label={cameraState === 'active' ? 'Restart camera' : 'Start camera'}
            className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-white p-1 transition-transform active:scale-95 disabled:opacity-60"
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#111315]">
              {cameraState === 'starting' ? (
                <RefreshCw className="h-5 w-5 animate-spin" />
              ) : cameraState === 'active' ? (
                <RefreshCw className="h-5 w-5" />
              ) : (
                <Camera className="h-5 w-5" />
              )}
            </span>
          </button>

          {/* Right: Clear / Ready for Next Scan */}
          <button
            type="button"
            onClick={clearNotice}
            aria-label="Clear scan notice"
            title="Clear scan notice"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
