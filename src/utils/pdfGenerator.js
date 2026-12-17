import { jsPDF } from 'jspdf';
import { generateQrDataUrl } from '@/utils/qrGenerator';

const TICKET_TEMPLATE_URL = '/ticket1.png';
const TEMPLATE_WIDTH_PX = 1983;
const TEMPLATE_HEIGHT_PX = 793;
const EXPORT_WIDTH_PX = 1586;
const EXPORT_HEIGHT_PX = Math.round(EXPORT_WIDTH_PX * (TEMPLATE_HEIGHT_PX / TEMPLATE_WIDTH_PX));

// A4 layout: 3 full-width tickets per page so the QR inside ticket1.png stays large (~22.7mm)
const TICKETS_PER_PAGE = 3;
const TICKET_WIDTH = 196;
const TICKET_HEIGHT = TICKET_WIDTH * (TEMPLATE_HEIGHT_PX / TEMPLATE_WIDTH_PX); // ~78.38mm
const TICKET_GAP_Y = 10;
const PAGE_MARGIN_X = (210 - TICKET_WIDTH) / 2; // 7mm
const PAGE_MARGIN_Y =
  (297 - (TICKETS_PER_PAGE * TICKET_HEIGHT + (TICKETS_PER_PAGE - 1) * TICKET_GAP_Y)) / 2;

// Exact measured inner gold border of public/ticket1.png:
// left=1589, right=1835, top=228, bottom=504 (246x276, center 1712, 366)
// White card fills the full 236x266 interior; QR stays 1:1 square (222x222) centered inside.
const BOX_W_PX = 236;
const BOX_H_PX = 266;
const BOX_X_RATIO = (1712 - BOX_W_PX / 2) / TEMPLATE_WIDTH_PX;
const BOX_Y_RATIO = (366 - BOX_H_PX / 2) / TEMPLATE_HEIGHT_PX;
const BOX_W_RATIO = BOX_W_PX / TEMPLATE_WIDTH_PX;
const BOX_H_RATIO = BOX_H_PX / TEMPLATE_HEIGHT_PX;

const QR_SIZE_PX = 222;
const QR_X_RATIO = (1712 - QR_SIZE_PX / 2) / TEMPLATE_WIDTH_PX;
const QR_Y_RATIO = (366 - QR_SIZE_PX / 2) / TEMPLATE_HEIGHT_PX;
const QR_W_RATIO = QR_SIZE_PX / TEMPLATE_WIDTH_PX;

const TEMPLATE_ALIAS = 'eclipse-2027-ticket1-bg';
let cachedTemplateDataUrl = null;

function yieldToBrowser() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function getTicketTemplateDataUrl() {
  if (cachedTemplateDataUrl) {
    return cachedTemplateDataUrl;
  }

  const response = await fetch(TICKET_TEMPLATE_URL);
  if (!response.ok) {
    throw new Error(
      `Ticket template (${TICKET_TEMPLATE_URL}) could not be loaded (HTTP ${response.status}).`
    );
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error(`Invalid ticket template image (${TICKET_TEMPLATE_URL}).`));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_WIDTH_PX;
    canvas.height = EXPORT_HEIGHT_PX;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to prepare canvas for ticket template.');
    }

    // Fill white first so transparent margins in ticket1.png do not render black in JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    cachedTemplateDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    return cachedTemplateDataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawTicketCard(doc, templateDataUrl, qrDataUrl, x, y) {
  doc.addImage(
    templateDataUrl,
    'JPEG',
    x,
    y,
    TICKET_WIDTH,
    TICKET_HEIGHT,
    TEMPLATE_ALIAS,
    'FAST'
  );

  const boxX = x + TICKET_WIDTH * BOX_X_RATIO;
  const boxY = y + TICKET_HEIGHT * BOX_Y_RATIO;
  const boxW = TICKET_WIDTH * BOX_W_RATIO;
  const boxH = TICKET_HEIGHT * BOX_H_RATIO;

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(boxX, boxY, boxW, boxH, 1.6, 1.6, 'F');

  const qrSize = TICKET_WIDTH * QR_W_RATIO;
  const qrX = x + TICKET_WIDTH * QR_X_RATIO;
  const qrY = y + TICKET_HEIGHT * QR_Y_RATIO;

  doc.addImage(
    qrDataUrl,
    'PNG',
    qrX,
    qrY,
    qrSize,
    qrSize,
    undefined,
    'FAST'
  );
}

/**
 * Triggers a browser download for a generated Blob URL.
 */
export function triggerPdfDownload(blobUrl, fileName) {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Generates an A4 PDF using /ticket1.png + QR codes, triggers download,
 * and returns { blobUrl, fileName, ticketCount } for mobile tap fallback.
 */
export async function generateTicketsPdf(tickets, { fileName, onProgress } = {}) {
  if (!Array.isArray(tickets) || tickets.length === 0) {
    throw new Error('No tickets available to export.');
  }

  if (onProgress) {
    onProgress({ current: 0, total: tickets.length, phase: 'Loading ticket artwork...' });
  }

  const templateDataUrl = await getTicketTemplateDataUrl();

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

    drawTicketCard(doc, templateDataUrl, qrDataUrl, PAGE_MARGIN_X, y);

    if (onProgress && (index % 10 === 0 || index === total - 1)) {
      onProgress({
        current: index + 1,
        total,
        phase: `Placing QR ${index + 1} / ${total}...`,
      });
      await yieldToBrowser();
    }
  }

  const finalName =
    fileName ||
    (total === 1
      ? `${tickets[0].ticket_number}-Pass.pdf`
      : `${tickets[0].ticket_number}_to_${tickets[total - 1].ticket_number}.pdf`);

  const pdfBlob = doc.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);

  triggerPdfDownload(blobUrl, finalName);

  return {
    blobUrl,
    fileName: finalName,
    ticketCount: total,
  };
}
