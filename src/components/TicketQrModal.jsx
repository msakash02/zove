import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EVENT_INFO } from '@/utils/eventConfig';
import { TICKET_TIERS } from '@/services/ticketService';
import { downloadTicketQrPng, generateQrDataUrl } from '@/utils/qrGenerator';

/**
 * Modal previewing an individual ticket's printable QR pass with PNG & single-PDF download.
 */
export function TicketQrModal({ ticket, onClose }) {
  const [qrUrl, setQrUrl] = useState('');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [readyPdf, setReadyPdf] = useState(null);
  const blobUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
    };
  }, []);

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

  const tierInfo = TICKET_TIERS.find((t) => t.value === ticket.category);

  const handleDownloadPdf = async () => {
    setExporting(true);
    setError('');
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setReadyPdf(null);

    try {
      const { generateTicketsPdf } = await import('@/utils/pdfGenerator');
      const result = await generateTicketsPdf([ticket]);
      blobUrlRef.current = result.blobUrl;
      setReadyPdf(result);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-sm rounded-[28px] border border-[#E2DFD3] bg-[#F7F5EE] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Badge tone="gold">{ticket.category}</Badge>
            <h2
              id="qr-modal-title"
              className="mt-2 font-mono text-xl font-bold text-[#111315]"
            >
              {ticket.ticket_number}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR preview"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DFD3] bg-white text-[#5E5D58] hover:text-[#111315]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-[24px] border border-[#E2DFD3] bg-white p-4 text-center">
          <p className="text-xs font-bold text-[#111315] uppercase">
            {EVENT_INFO.eventName}
          </p>
          <p className="mt-1 text-[11px] text-[#5E5D58]">
            {EVENT_INFO.date} &bull; {EVENT_INFO.venueName}
          </p>

          <div className="mx-auto mt-3 flex h-52 w-52 items-center justify-center rounded-2xl border border-[#E2DFD3] bg-white p-2.5">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`QR code for ${ticket.ticket_number}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <Loader2 className="h-7 w-7 animate-spin text-[#111315]" />
            )}
          </div>

          <p className="mt-3 text-[11px] font-semibold text-[#5E5D58]">
            {tierInfo ? tierInfo.perks.join(' • ') : 'ONE-TIME ENTRY ONLY • INVALID AFTER FIRST SCAN'}
          </p>
        </div>

        {error ? <p className="mt-3 text-xs font-semibold text-[#DC2626]">{error}</p> : null}

        {readyPdf ? (
          <a
            href={readyPdf.blobUrl}
            download={readyPdf.fileName}
            className="mt-3 flex min-h-10 items-center justify-center gap-2 rounded-full bg-white px-4 text-xs font-bold text-[#15803D]"
          >
            <Download className="h-4 w-4" />
            <span>Tap to Save Pass PDF</span>
          </a>
        ) : null}

        <div className="mt-4 flex gap-2.5">
          <Button
            type="button"
            variant="primary"
            onClick={handleDownloadPdf}
            disabled={exporting || !qrUrl}
            className="flex-1"
          >
            <FileText className="h-4 w-4" />
            {exporting ? 'Creating...' : 'Pass PDF'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => downloadTicketQrPng(ticket)}
            disabled={!qrUrl}
            className="flex-1"
          >
            <Download className="h-4 w-4" />
            QR PNG
          </Button>
        </div>
      </div>
    </div>
  );
}
