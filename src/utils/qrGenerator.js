import QRCode from 'qrcode';

/**
 * Generates a high-contrast PNG data URL for an opaque QR token.
 * Contains ONLY the opaque token (no customer info or sequential ID).
 *
 * @param {string} qrToken
 * @param {{ width?: number }} [options]
 * @returns {Promise<string>}
 */
export async function generateQrDataUrl(qrToken, { width = 320 } = {}) {
  if (!qrToken) {
    throw new Error('Cannot generate QR code without a token.');
  }

  return QRCode.toDataURL(qrToken, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width,
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
}

/**
 * Triggers a browser PNG download for a single ticket's QR code.
 *
 * @param {{ ticket_number: string, qr_token: string }} ticket
 */
export async function downloadTicketQrPng(ticket) {
  const dataUrl = await generateQrDataUrl(ticket.qr_token, { width: 512 });
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${ticket.ticket_number}-QR.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
