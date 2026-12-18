import { Suspense, lazy, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const QrScannerView = lazy(() =>
  import('@/components/QrScannerView').then((m) => ({ default: m.QrScannerView }))
);

/**
 * Full-screen slide-up / slide-down Scanner sheet.
 */
export function ScannerPage() {
  const { staff } = useAuth();
  const navigate = useNavigate();
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const handleClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
  };

  const handleAnimationComplete = () => {
    if (closingRef.current) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      navigate('/admin');
    }
  };

  return (
    <motion.div
      initial={{ y: '100%' }}
      animate={{ y: closing ? '100%' : 0 }}
      transition={{
        type: 'spring',
        stiffness: 300,
        damping: 32,
        mass: 0.9,
      }}
      onAnimationComplete={handleAnimationComplete}
      className="fixed inset-x-0 top-0 z-50 mx-auto flex h-[100dvh] w-full max-w-[460px] flex-col overflow-hidden bg-[#EAE9E4] shadow-2xl"
    >
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center bg-[#EAE9E4]">
            <Loader2 className="h-7 w-7 animate-spin text-[#111315]" />
          </div>
        }
      >
        <QrScannerView
          initialGateId={staff?.gate_id || 'GATE-A'}
          onClose={handleClose}
          closeLabel="Close scanner"
        />
      </Suspense>
    </motion.div>
  );
}
