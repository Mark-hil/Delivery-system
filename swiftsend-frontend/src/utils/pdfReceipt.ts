import { formatDateTime } from "@/utils/formatters";

import { isNativeMobile, shareBlobNatively } from "@/services/nativeBridge";

export interface ReceiptData {
  receiptNumber: string;
  trackingNumber: string;
  issuedAt: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  pickupAddress: string;
  dropoffAddress: string;
  vehicleType?: string;
  scheduledPickupLabel?: string;
  distanceKm?: number;
  etaMinutes?: number;
  baseFee: number;
  distanceFee: number;
  surgeFee?: number;
  serviceFee: number;
  promoCode?: string;
  discountAmount?: number;
  totalPaid: number;
  paymentMethod: string;
  status: string;
}

function pdfEscape(text: string): string {
  // Strip/replace non-WinAnsi characters so standard Type1 Helvetica never outputs garbled glyphs
  const ascii = text
    .replace(/₵/g, "GHS ")
    .replace(/→/g, "->")
    .replace(/–|—/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ascii.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function fmtGhs(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `GHS ${n.toFixed(2)}`;
}

function wrapLines(text: string, maxChars: number): string[] {
  const clean = text
    .replace(/→/g, "->")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return ["-"];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a standards-compliant PDF 1.4 binary document using built-in
 * Helvetica & Helvetica-Bold fonts (no external network dependencies) and
 * returns a downloadable `Blob`.
 */
export function buildReceiptPdfBlob(data: ReceiptData): Blob {
  const pageW = 595; // A4 width in points
  const pageH = 842; // A4 height in points
  const margin = 44;
  const contentW = pageW - margin * 2;

  const cmds: string[] = [];

  const drawRect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number, fill = true) => {
    cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} ${fill ? "rg" : "RG"}`);
    cmds.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${fill ? "f" : "S"}`);
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, width = 0.75, gray = 0.88) => {
    cmds.push(`${gray.toFixed(3)} ${gray.toFixed(3)} ${gray.toFixed(3)} RG`);
    cmds.push(`${width.toFixed(2)} w`);
    cmds.push(`${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.08, 0.09, 0.11]
  ) => {
    cmds.push("BT");
    cmds.push(`/${bold ? "F2" : "F1"} ${size} Tf`);
    cmds.push(`${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg`);
    cmds.push(`1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm`);
    cmds.push(`(${pdfEscape(text)}) Tj`);
    cmds.push("ET");
  };

  const drawRightText = (
    text: string,
    rightX: number,
    y: number,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.08, 0.09, 0.11]
  ) => {
    const safe = pdfEscape(text);
    // Approximate width for Helvetica (avg ~0.52 * size per char, slightly wider for bold)
    const charW = size * (bold ? 0.56 : 0.51);
    const estWidth = safe.length * charW;
    drawText(text, Math.max(margin, rightX - estWidth), y, size, bold, rgb);
  };

  // Top dark-green & black branded header banner
  drawRect(0, pageH - 116, pageW, 116, 0.078, 0.094, 0.106, true);
  drawRect(0, pageH - 120, pageW, 4, 0.086, 0.639, 0.290, true);

  drawText("SWIFTSEND", margin, pageH - 48, 20, true, [1, 1, 1]);
  drawText("Official Payment & Delivery Receipt", margin, pageH - 68, 10.5, false, [0.82, 0.94, 0.87]);
  drawText("Ghana Intra-City & Express Logistics", margin, pageH - 85, 9, false, [0.65, 0.72, 0.69]);

  drawRightText(`Receipt #${data.receiptNumber}`, pageW - margin, pageH - 48, 10.5, true, [1, 1, 1]);
  drawRightText(formatDateTime(data.issuedAt), pageW - margin, pageH - 66, 9.5, false, [0.82, 0.94, 0.87]);
  drawRightText(`Status: ${data.status.toUpperCase()}`, pageW - margin, pageH - 84, 9.5, true, [0.45, 0.93, 0.62]);

  let y = pageH - 152;

  // Tracking & Customer Box
  drawRect(margin, y - 74, contentW, 82, 0.965, 0.973, 0.969, true);
  cmds.push("0.75 w");
  drawRect(margin, y - 74, contentW, 82, 0.88, 0.91, 0.89, false);

  drawText("TRACKING NUMBER", margin + 16, y - 10, 8.5, true, [0.36, 0.40, 0.44]);
  drawText(data.trackingNumber, margin + 16, y - 28, 14, true, [0.059, 0.478, 0.216]);

  drawText("CUSTOMER", margin + 270, y - 10, 8.5, true, [0.36, 0.40, 0.44]);
  drawText(data.customerName || "SwiftSend Customer", margin + 270, y - 27, 11, true, [0.08, 0.09, 0.11]);
  if (data.customerPhone) {
    drawText(data.customerPhone, margin + 270, y - 43, 9.5, false, [0.36, 0.40, 0.44]);
  }
  if (data.customerEmail) {
    drawText(data.customerEmail, margin + 270, y - 57, 9, false, [0.36, 0.40, 0.44]);
  }

  drawText(`Payment Method: ${data.paymentMethod}`, margin + 16, y - 55, 9.5, false, [0.22, 0.25, 0.29]);

  y -= 104;

  // Route & Trip Details
  drawText("DELIVERY ROUTE & TRIP SUMMARY", margin, y, 10, true, [0.059, 0.478, 0.216]);
  y -= 8;
  drawLine(margin, y, pageW - margin, y, 1.0, 0.86);
  y -= 20;

  drawText("Pickup:", margin, y, 9.5, true, [0.36, 0.40, 0.44]);
  const pickupLines = wrapLines(data.pickupAddress, 68);
  pickupLines.forEach((line, idx) => {
    drawText(line, margin + 88, y - idx * 14, 10, false, [0.08, 0.09, 0.11]);
  });
  y -= Math.max(1, pickupLines.length) * 14 + 8;

  drawText("Drop-off:", margin, y, 9.5, true, [0.36, 0.40, 0.44]);
  const dropoffLines = wrapLines(data.dropoffAddress, 68);
  dropoffLines.forEach((line, idx) => {
    drawText(line, margin + 88, y - idx * 14, 10, false, [0.08, 0.09, 0.11]);
  });
  y -= Math.max(1, dropoffLines.length) * 14 + 10;

  const metaParts: string[] = [];
  if (data.vehicleType) metaParts.push(`Vehicle: ${data.vehicleType.toUpperCase()}`);
  if (data.scheduledPickupLabel) metaParts.push(`Scheduled Pickup: ${data.scheduledPickupLabel}`);
  if (data.distanceKm != null) metaParts.push(`Distance: ${data.distanceKm} km`);
  if (data.etaMinutes != null) metaParts.push(`Est. Duration: ${data.etaMinutes} min`);
  if (metaParts.length > 0) {
    drawText(metaParts.join("   |   "), margin, y, 9.5, false, [0.36, 0.40, 0.44]);
    y -= 24;
  } else {
    y -= 10;
  }

  // Fare Breakdown Table
  drawText("PAYMENT BREAKDOWN", margin, y, 10, true, [0.059, 0.478, 0.216]);
  y -= 8;
  drawLine(margin, y, pageW - margin, y, 1.0, 0.86);
  y -= 22;

  const addFeeRow = (label: string, value: string, highlight?: [number, number, number]) => {
    drawText(label, margin + 4, y, 10.5, false, highlight ?? [0.22, 0.25, 0.29]);
    drawRightText(value, pageW - margin - 4, y, 10.5, true, highlight ?? [0.08, 0.09, 0.11]);
    y -= 20;
    drawLine(margin, y + 7, pageW - margin, y + 7, 0.5, 0.92);
  };

  addFeeRow("Base delivery fee", fmtGhs(data.baseFee));
  addFeeRow("Distance fee", fmtGhs(data.distanceFee));
  if (data.surgeFee && data.surgeFee > 0) {
    addFeeRow("Peak-hour surge fee", fmtGhs(data.surgeFee));
  }
  addFeeRow("Platform service fee", fmtGhs(data.serviceFee));

  if (data.discountAmount && data.discountAmount > 0) {
    addFeeRow(
      `Promo discount${data.promoCode ? ` (${data.promoCode})` : ""}`,
      `- ${fmtGhs(data.discountAmount)}`,
      [0.059, 0.478, 0.216]
    );
  }

  y -= 8;
  // Total Box
  drawRect(margin, y - 14, contentW, 40, 0.906, 0.965, 0.929, true);
  drawRect(margin, y - 14, contentW, 40, 0.086, 0.639, 0.290, false);
  drawText("TOTAL PAID", margin + 16, y + 2, 12, true, [0.059, 0.478, 0.216]);
  drawRightText(fmtGhs(data.totalPaid), pageW - margin - 16, y + 1, 14, true, [0.059, 0.478, 0.216]);

  // Footer
  drawLine(margin, 86, pageW - margin, 86, 0.6, 0.88);
  drawText(
    "Thank you for choosing SwiftSend. Keep this receipt for your delivery and accounting records.",
    margin,
    68,
    9,
    false,
    [0.36, 0.40, 0.44]
  );
  drawText(
    `Generated on ${new Date().toISOString().slice(0, 10)} · Support: support@swiftsend.app`,
    margin,
    53,
    8.5,
    false,
    [0.52, 0.56, 0.60]
  );

  const streamContent = cmds.join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadReceiptPdf(data: ReceiptData): string {
  const blob = buildReceiptPdfBlob(data);
  const safeRef = (data.trackingNumber || data.receiptNumber || "receipt").replace(/[^a-zA-Z0-9_-]/g, "_");
  const filename = `SwiftSend-Receipt-${safeRef}.pdf`;

  if (isNativeMobile()) {
    shareBlobNatively(blob, filename, `SwiftSend Receipt #${safeRef}`).catch(() => {});
    return filename;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return filename;
}
