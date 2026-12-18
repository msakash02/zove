import { jsPDF } from 'jspdf';
import { generateQrDataUrl } from '@/utils/qrGenerator';

const TEMPLATE_BY_CATEGORY = {
  'GA + Unlimited Food (₹1,299)': {
    url: '/ticket1299.PNG',
    alias: 'eclipse-ticket-1299',
  },
  'GA Entry (₹999)': {
    url: '/ticket999.PNG',
    alias: 'eclipse-ticket-999',
  },
};

const DEFAULT_TEMPLATE = TEMPLATE_BY_CATEGORY['GA Entry (₹999)'];

const TEMPLATE_WIDTH_PX = 2170;
const TEMPLATE_HEIGHT_PX = 725;
const EXPORT_WIDTH_PX = 1600;
const EXPORT_HEIGHT_PX = Math.round(EXPORT_WIDTH_PX * (TEMPLATE_HEIGHT_PX / TEMPLATE_WIDTH_PX));

// A4 layout: 4 full-width tickets per page (196mm x 65.48mm)
const TICKETS_PER_PAGE = 4;
const TICKET_WIDTH = 196;
const TICKET_HEIGHT = TICKET_WIDTH * (TEMPLATE_HEIGHT_PX / TEMPLATE_WIDTH_PX);
const TICKET_GAP_Y = 5;
const PAGE_MARGIN_X = (210 - TICKET_WIDTH) / 2;
const PAGE_MARGIN_Y =
  (297 - (TICKETS_PER_PAGE * TICKET_HEIGHT + (TICKETS_PER_PAGE - 1) * TICKET_GAP_Y)) / 2;

// Right-side QR placement centered above the bottom-right gold plaque (clear of ECLIPSE text)
const QR_X_RATIO = 0.855;
const QR_Y_RATIO = 0.38;
const QR_W_RATIO = 0.122; // ~23.9mm x 23.9mm square on 196mm ticket

// Bottom-right gold plaque center for printing ticket code
const CODE_CENTER_X_RATIO = 0.916;
const CODE_BASELINE_Y_RATIO = 0.912;

const templateCache = new Map();

function yieldToBrowser() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function getTicketTemplateDataUrl(templateConfig) {
  if (templateCache.has(templateConfig.url)) {
    return templateCache.get(templateConfig.url);
  }

  const response = await fetch(templateConfig.url);
  if (!response.ok) {
    throw new Error(
      `Ticket template (${templateConfig.url}) could not be loaded (HTTP ${response.status}).`
    );
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error(`Invalid ticket template image (${templateConfig.url}).`));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_WIDTH_PX;
    canvas.height = EXPORT_HEIGHT_PX;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to prepare canvas for ticket template.');
    }

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    templateCache.set(templateConfig.url, dataUrl);
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawTicketCard(doc, ticket, templateConfig, templateDataUrl, qrDataUrl, x, y) {
  doc.addImage(
    templateDataUrl,
    'JPEG',
    x,
    y,
    TICKET_WIDTH,
    TICKET_HEIGHT,
    templateConfig.alias,
    'FAST'
  );

  // Right-side white QR box with thin gold border above the gold plaque
  const qrBoxSize = TICKET_WIDTH * QR_W_RATIO;
  const qrBoxX = x + TICKET_WIDTH * QR_X_RATIO;
  const qrBoxY = y + TICKET_HEIGHT * QR_Y_RATIO;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.45);
  doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 1.4, 1.4, 'FD');

  const inset = 0.8;
  doc.addImage(
    qrDataUrl,
    'PNG',
    qrBoxX + inset,
    qrBoxY + inset,
    qrBoxSize - inset * 2,
    qrBoxSize - inset * 2,
    undefined,
    'FAST'
  );

  // Ticket code centered inside the bottom-right gold plaque
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(17, 19, 21);
  doc.text(
    ticket.ticket_number,
    x + TICKET_WIDTH * CODE_CENTER_X_RATIO,
    y + TICKET_HEIGHT * CODE_BASELINE_Y_RATIO,
    { align: 'center' }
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
 * Generates an A4 PDF matching each ticket's category (/ticket1299.PNG or /ticket999.PNG),
 * places QR codes on the right side, triggers download, and returns Blob metadata.
 */
export async function generateTicketsPdf(tickets, { fileName, onProgress } = {}) {
  if (!Array.isArray(tickets) || tickets.length === 0) {
    throw new Error('No tickets available to export.');
  }

  if (onProgress) {
    onProgress({ current: 0, total: tickets.length, phase: 'Loading ticket artwork...' });
  }

  // Preload only the templates required by this batch
  const requiredConfigs = new Map();
  for (const ticket of tickets) {
    const cfg = TEMPLATE_BY_CATEGORY[ticket.category] || DEFAULT_TEMPLATE;
    requiredConfigs.set(cfg.url, cfg);
  }

  const templateDataByUrl = new Map();
  for (const [url, cfg] of requiredConfigs.entries()) {
    const dataUrl = await getTicketTemplateDataUrl(cfg);
    templateDataByUrl.set(url, dataUrl);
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

    const cfg = TEMPLATE_BY_CATEGORY[ticket.category] || DEFAULT_TEMPLATE;
    const templateDataUrl = templateDataByUrl.get(cfg.url);
    const qrDataUrl = await generateQrDataUrl(ticket.qr_token, { width: 260 });
    const y = PAGE_MARGIN_Y + slotOnPage * (TICKET_HEIGHT + TICKET_GAP_Y);

    drawTicketCard(doc, ticket, cfg, templateDataUrl, qrDataUrl, PAGE_MARGIN_X, y);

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
