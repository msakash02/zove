import { jsPDF } from 'jspdf';
import { EVENT_INFO } from '@/utils/eventConfig';
import { generateQrDataUrl } from '@/utils/qrGenerator';

const TICKETS_PER_PAGE = 4;
const PAGE_MARGIN_X = 10;
const PAGE_MARGIN_Y = 10;
const TICKET_WIDTH = 190; // A4 width (210mm) - 20mm margins
const TICKET_HEIGHT = 66;
const TICKET_GAP_Y = 4;

/**
 * Yields back to the browser event loop so large batch exports stay responsive.
 */
function yieldToBrowser() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Draws one New Year event ticket card at (x, y) on the current A4 jsPDF page.
 */
function drawTicketCard(doc, ticket, qrDataUrl, x, y) {
  const stubWidth = 56;
  const infoWidth = TICKET_WIDTH - stubWidth;

  // Outer card background (#0C1015) and border (#434240)
  doc.setFillColor(12, 16, 21);
  doc.setDrawColor(67, 66, 64);
  doc.setLineWidth(0.4);
  doc.roundedRect(x, y, TICKET_WIDTH, TICKET_HEIGHT, 3, 3, 'FD');

  // Top gold accent strip on the info side
  doc.setFillColor(212, 175, 55);
  doc.rect(x + 0.3, y + 0.3, infoWidth - 0.3, 2.2, 'F');

  // Crisp white QR stub on the right for reliable camera scanning
  const stubX = x + infoWidth;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(stubX, y + 0.3, stubWidth - 0.3, TICKET_HEIGHT - 0.6, 2.5, 2.5, 'F');

  // Dashed tear/perforation divider
  doc.setDrawColor(166, 166, 166);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(stubX, y + 2, stubX, y + TICKET_HEIGHT - 2);
  doc.setLineDashPattern([], 0);

  // Event eyebrow
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(212, 175, 55);
  doc.text('OFFICIAL ENTRY PASS  •  NYE 2027', x + 6, y + 9);

  // Event Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(EVENT_INFO.eventName, x + 6, y + 16.5);

  // Date & Venue
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(210, 214, 220);
  doc.text(`${EVENT_INFO.date}  |  ${EVENT_INFO.time}`, x + 6, y + 23);
  doc.text(`${EVENT_INFO.venueName}, ${EVENT_INFO.venueAddress}`, x + 6, y + 28);

  // Category pill + Ticket Number box
  doc.setFillColor(32, 32, 32);
  doc.setDrawColor(67, 66, 64);
  doc.roundedRect(x + 6, y + 32.5, 62, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(166, 166, 166);
  doc.text('ENTRY CATEGORY', x + 8.5, y + 36.2);
  doc.setFontSize(8.5);
  doc.setTextColor(230, 193, 90);
  doc.text(ticket.category.toUpperCase(), x + 8.5, y + 40.5);

  doc.setFillColor(32, 32, 32);
  doc.roundedRect(x + 71, y + 32.5, 55, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(166, 166, 166);
  doc.text('TICKET NUMBER', x + 73.5, y + 36.2);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text(ticket.ticket_number, x + 73.5, y + 40.7);

  // Entry Instructions
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(166, 166, 166);
  doc.text(
    `Doors open ${EVENT_INFO.doorsOpen}. Present QR at entrance gate with valid photo ID.`,
    x + 6,
    y + 49.5
  );

  // One-time entry disclaimer bar
  doc.setFillColor(32, 32, 32);
  doc.roundedRect(x + 6, y + 53.5, infoWidth - 12, 7.5, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text(
    'ONE-TIME ENTRY ONLY  •  PASS BECOMES INVALID AFTER FIRST SCAN',
    x + 9,
    y + 58.3
  );

  // QR Image inside the right white stub (43mm x 43mm for fast mobile scanning)
  const qrSize = 43;
  const qrX = stubX + (stubWidth - qrSize) / 2;
  const qrY = y + 5.5;
  doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

  // Ticket number & scan instruction beneath QR
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(12, 16, 21);
  doc.text(ticket.ticket_number, stubX + stubWidth / 2, y + 54.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(90, 95, 105);
  doc.text('SCAN AT GATE', stubX + stubWidth / 2, y + 59.5, { align: 'center' });
}

/**
 * Generates and downloads a multi-ticket-per-page A4 PDF for the given tickets.
 *
 * @param {Array<object>} tickets
 * @param {{ fileName?: string, onProgress?: (info: { current: number, total: number, phase: string }) => void }} [options]
 */
export async function generateTicketsPdf(tickets, { fileName, onProgress } = {}) {
  if (!Array.isArray(tickets) || tickets.length === 0) {
    throw new Error('No tickets available to export.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const total = tickets.length;

  for (let index = 0; index < total; index += 1) {
    const ticket = tickets[index];
    const slotOnPage = index % TICKETS_PER_PAGE;

    if (index > 0 && slotOnPage === 0) {
      doc.addPage('a4', 'portrait');
    }

    const qrDataUrl = await generateQrDataUrl(ticket.qr_token, { width: 260 });
    const y = PAGE_MARGIN_Y + slotOnPage * (TICKET_HEIGHT + TICKET_GAP_Y);

    drawTicketCard(doc, ticket, qrDataUrl, PAGE_MARGIN_X, y);

    if (onProgress && (index % 10 === 0 || index === total - 1)) {
      onProgress({
        current: index + 1,
        total,
        phase: `Rendering QR & layout (${index + 1} / ${total})...`,
      });
      await yieldToBrowser();
    }
  }

  const defaultName =
    total === 1
      ? `${tickets[0].ticket_number}-Pass.pdf`
      : `${tickets[0].ticket_number}_to_${tickets[total - 1].ticket_number}.pdf`;

  doc.save(fileName || defaultName);
}
