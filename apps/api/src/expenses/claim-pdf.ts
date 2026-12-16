import { PDFDocument, PDFFont, PDFPage, StandardFonts } from 'pdf-lib';

// Answer 3303 (10): a claim as one PDF for the audit file: the claim, its lines with the GST split, the decisions, then
// every bill (a photo on its own page, a PDF bill's own pages). Built with pdf-lib like the evidence pack and the letter
// stamp. Nothing is stored: the PDF is made on each download.

export interface ClaimPdfLine {
  lineNo: number;
  spentOn: string;
  category: string;
  merchant: string | null;
  description: string | null;
  claimed: string;
  approved: string | null;
  supplierGstin: string | null;
  invoiceNo: string | null;
  taxable: string | null;
  cgst: string | null;
  sgst: string | null;
  igst: string | null;
  bill: { mime: string; bytes: Buffer } | null;
}
export interface ClaimPdfData {
  company: string;
  entity: string;
  title: string;
  employee: string;
  employeeCode: string | null;
  currency: string;
  status: string;
  submittedOn: string | null;
  claimedTotal: string;
  approvedTotal: string | null;
  decisions: { step: string; by: string; decision: string; on: string }[];
  lines: ClaimPdfLine[];
  madeBy: string;
  madeAt: Date;
}

/** Standard PDF fonts carry Latin-1 only: other characters become "?" (₹ is written as the currency code). */
const plain = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E -ÿ]/g, '?');
const sum = (xs: (string | null)[]) => xs.reduce((t, x) => t + Math.round(Number(x ?? 0) * 100), 0);
const amt = (p: number) => (p / 100).toFixed(2);

export async function claimPdf(d: ClaimPdfData): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(plain(`Expense claim: ${d.title}`));
  pdf.setCreator('YukthiX');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage([842, 595]);
  let y = 545;
  const newPage = () => {
    page = pdf.addPage([842, 595]);
    y = 545;
  };
  const text = (s: string, x: number, o: { size?: number; f?: PDFFont; width?: number } = {}) => {
    const size = o.size ?? 9;
    const f = o.f ?? font;
    let t = plain(s);
    // A cell narrower than its text is cut with "...".
    if (o.width) while (t.length > 1 && f.widthOfTextAtSize(t, size) > o.width) t = `${t.slice(0, -4)}...`;
    page.drawText(t, { x, y, size, font: f });
  };
  const line = (s: string, o: { size?: number; f?: PDFFont; gap?: number } = {}) => {
    if (y < 50) newPage();
    text(s, 40, { ...o, width: 760 });
    y -= (o.size ?? 9) + 5 + (o.gap ?? 0);
  };

  line(`Expense claim: ${d.title}`, { size: 15, f: bold, gap: 4 });
  line(`${d.company} · ${d.entity}`);
  line(`Employee: ${d.employee}${d.employeeCode ? ` (${d.employeeCode})` : ''}`);
  line(`Status: ${d.status}${d.submittedOn ? ` · sent on ${d.submittedOn}` : ''}`);
  line(`Claimed: ${d.currency} ${d.claimedTotal}${d.approvedTotal ? ` · approved: ${d.currency} ${d.approvedTotal}` : ''}`, { gap: 8 });

  // The lines with the GST split.
  const cols: [string, number, number][] = [['#', 40, 20], ['Date', 62, 58], ['Category', 122, 90], ['Merchant / what for', 214, 150], ['Supplier GSTIN', 366, 92], ['Invoice', 460, 62], ['Taxable', 524, 52], ['CGST', 578, 44], ['SGST', 624, 44], ['IGST', 670, 44], ['Claimed', 716, 42], ['Approved', 760, 44]];
  const row = (cells: string[], f: PDFFont = font) => {
    if (y < 50) newPage();
    cells.forEach((c, i) => text(c, cols[i]![1], { f, size: 8, width: cols[i]![2] }));
    y -= 13;
  };
  row(cols.map((c) => c[0]), bold);
  for (const l of d.lines) row([String(l.lineNo), l.spentOn, l.category, [l.merchant, l.description].filter(Boolean).join(' · ') || '-', l.supplierGstin ?? '-', l.invoiceNo ?? '-', l.taxable ?? '-', l.cgst ?? '-', l.sgst ?? '-', l.igst ?? '-', l.claimed, l.approved ?? '-']);
  row(['', '', 'Total', '', '', '', amt(sum(d.lines.map((l) => l.taxable))), amt(sum(d.lines.map((l) => l.cgst))), amt(sum(d.lines.map((l) => l.sgst))), amt(sum(d.lines.map((l) => l.igst))), amt(sum(d.lines.map((l) => l.claimed))), d.approvedTotal ?? '-'], bold);
  y -= 8;

  line('Decisions', { size: 11, f: bold, gap: 2 });
  if (!d.decisions.length) line('No decision yet.');
  for (const x of d.decisions) line(`${x.on} · ${x.step}: ${x.decision} by ${x.by}`);
  y -= 6;
  line(`Made on ${d.madeAt.toISOString().replace('T', ' ').slice(0, 16)} UTC by ${d.madeBy}. The bills follow, one per page, in line order.`, { size: 8 });

  // The bills.
  for (const l of d.lines) {
    if (!l.bill) continue;
    const heading = `Line ${l.lineNo} bill: ${l.category}, ${l.spentOn}, ${d.currency} ${l.claimed}`;
    try {
      if (l.bill.mime === 'application/pdf') {
        const src = await PDFDocument.load(l.bill.bytes, { ignoreEncryption: false });
        const pages = await pdf.copyPages(src, src.getPageIndices());
        pages.forEach((p, i) => {
          pdf.addPage(p);
          if (i === 0) p.drawText(plain(heading), { x: 20, y: p.getHeight() - 14, size: 8, font: bold });
        });
      } else {
        const img = l.bill.mime === 'image/png' ? await pdf.embedPng(l.bill.bytes) : await pdf.embedJpg(l.bill.bytes);
        newPage();
        line(heading, { size: 10, f: bold });
        const fit = img.scaleToFit(762, 470);
        page.drawImage(img, { x: 40, y: y - fit.height, width: fit.width, height: fit.height });
      }
    } catch {
      newPage();
      line(heading, { size: 10, f: bold });
      line('This bill could not be placed in the PDF (it may be protected). Open it from the claim in YukthiX.');
    }
  }
  return Buffer.from(await pdf.save());
}
