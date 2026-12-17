import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EVENT_INFO } from '@/utils/eventConfig';
import { generateTicketsPdf } from '@/utils/pdfGenerator';
import { downloadTicketQrPng, generateQrDataUrl } from '@/utils/qrGenerator';

/**
 * Modal previewing an individual ticket's printable QR pass with PNG & single-PDF download.
 */
export function TicketQrModal({ ticket, onClose }) {
  const [qrUrl, setQrUrl] = useState('');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!ticket) return undefined;
    let active = true;

    generateQrDataUrl(ticket.qr_token, { width: 360 })
      .then((url) => {
        if (!active) return;
        setQrUrl(url);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to render QR code.');
      });

    return () => {
      active = false;
    };
  }, [ticket]);

  if (!ticket) return null;

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      await generateTicketsPdf([ticket]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#434240] bg-[#202020] p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Badge tone="gold">{ticket.category}</Badge>
            <h2
              id="qr-modal-title"
              className="mt-2 font-mono text-2xl font-bold text-white"
            >
              {ticket.ticket_number}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR preview"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#434240] bg-[#0C1015] text-[#A6A6A6] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl border border-[#434240] bg-[#0C1015] p-4 text-center">
          <p className="text-xs font-semibold text-[#D4AF37] uppercase">
            {EVENT_INFO.eventName}
          </p>
          <p className="mt-1 text-xs text-[#A6A6A6]">
            {EVENT_INFO.date} &bull; {EVENT_INFO.venueName}
          </p>

          <div className="mx-auto mt-4 flex h-56 w-56 items-center justify-center rounded-2xl bg-white p-3">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`QR code for ${ticket.ticket_number}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <Loader2 className="h-7 w-7 animate-spin text-[#030302]" />
            )}
          </div>

          <p className="mt-3 text-xs font-semibold text-white">
            ONE-TIME ENTRY ONLY &bull; INVALID AFTER FIRST SCAN
          </p>
        </div>

        {error ? (
          <p className="mt-3 text-xs text-red-400">{error}</p>
        ) : null}

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            variant="primary"
            onClick={handleDownloadPdf}
            disabled={exporting || !qrUrl}
            className="w-full"
          >
            <FileText className="h-4 w-4" />
            {exporting ? 'Creating PDF...' : 'Download Pass PDF'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => downloadTicketQrPng(ticket)}
            disabled={!qrUrl}
            className="w-full"
          >
            <Download className="h-4 w-4 text-[#D4AF37]" />
            QR PNG
          </Button>
        </div>
      </div>
    </div>
  );
}
