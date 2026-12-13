import PDFDocument from 'pdfkit';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import ExcelJS from 'exceljs';
import PptxGenJS from 'pptxgenjs';

export interface ExportSection {
  heading?: string;
  body: string;
}

export async function exportToPdfBuffer(input: {
  title: string;
  subtitle?: string;
  sections: ExportSection[];
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 52, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).fillColor('#0F172A').text(input.title, { align: 'left' });
    if (input.subtitle) {
      doc.moveDown(0.3);
      doc.fontSize(10).fillColor('#475569').text(input.subtitle);
    }
    doc.moveDown(1);

    for (const sec of input.sections) {
      if (sec.heading) {
        doc.fontSize(13).fillColor('#0369A1').text(sec.heading);
        doc.moveDown(0.25);
      }
      doc.fontSize(10.5).fillColor('#1E293B').text(sec.body || '', {
        lineGap: 3,
      });
      doc.moveDown(0.8);
    }

    doc.end();
  });
}

export async function exportToDocxBuffer(input: {
  title: string;
  subtitle?: string;
  sections: ExportSection[];
}): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({
      text: input.title,
      heading: HeadingLevel.TITLE,
    }),
  ];

  if (input.subtitle) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: input.subtitle, italics: true, color: '475569' })],
      }),
    );
  }

  for (const sec of input.sections) {
    if (sec.heading) {
      children.push(
        new Paragraph({
          text: sec.heading,
          heading: HeadingLevel.HEADING_2,
        }),
      );
    }
    const lines = (sec.body || '').split('\n');
    for (const line of lines) {
      children.push(new Paragraph({ text: line }));
    }
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  return Packer.toBuffer(doc);
}

export async function exportToXlsxBuffer(input: {
  sheetName: string;
  headers: string[];
  rows: (string | number | boolean | null)[][];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Universal AI Workforce Platform';
  const sheet = wb.addWorksheet((input.sheetName || 'Export').slice(0, 31));

  const headerRow = sheet.addRow(input.headers);
  headerRow.font = { bold: true };
  for (const r of input.rows) {
    sheet.addRow(r);
  }

  sheet.columns.forEach((col) => {
    col.width = 22;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function exportToPptxBuffer(input: {
  title: string;
  subtitle?: string;
  slides: { title: string; bullets: string[] }[];
}): Promise<Buffer> {
  const PptxConstructor = (PptxGenJS as any).default || PptxGenJS;
  const pptx = new PptxConstructor();
  pptx.author = 'Universal AI Workforce Platform';
  pptx.title = input.title;

  const cover = pptx.addSlide();
  cover.background = { color: '0F172A' };
  cover.addText(input.title, {
    x: 0.7,
    y: 1.8,
    w: 8.6,
    h: 1.2,
    fontSize: 30,
    bold: true,
    color: 'F8FAFC',
  });
  if (input.subtitle) {
    cover.addText(input.subtitle, {
      x: 0.7,
      y: 3.1,
      w: 8.6,
      h: 0.8,
      fontSize: 15,
      color: '94A3B8',
    });
  }

  for (const s of input.slides) {
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addText(s.title, {
      x: 0.6,
      y: 0.5,
      w: 8.8,
      h: 0.7,
      fontSize: 22,
      bold: true,
      color: '0369A1',
    });
    const bodyText = s.bullets.map((b) => `• ${b}`).join('\n');
    slide.addText(bodyText || '', {
      x: 0.7,
      y: 1.4,
      w: 8.6,
      h: 3.6,
      fontSize: 14,
      color: '1E293B',
      valign: 'top',
    });
  }

  const output = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(output) ? output : Buffer.from(output as ArrayBuffer);
}
