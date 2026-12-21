import crypto from 'node:crypto';
import zlib from 'node:zlib';
import PDFDocument from 'pdfkit';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import ExcelJS from 'exceljs';
import PptxGenJS from 'pptxgenjs';
import { getSupabaseAdmin } from './supabase.ts';
import { getJsonFromStorage, isR2Configured, putJsonToStorage } from './r2.ts';

export interface ExportSection {
  heading?: string;
  body: string;
}

export interface DocumentSealRecord {
  sealId: string;
  title: string;
  issuer: string;
  contentSha256: string;
  hmacSha256: string;
  issuedAt: string;
}

const gSeal = globalThis as typeof globalThis & {
  __uawPdfSealRegistry?: Map<string, DocumentSealRecord>;
};

function getSealRegistry(): Map<string, DocumentSealRecord> {
  if (!gSeal.__uawPdfSealRegistry) {
    gSeal.__uawPdfSealRegistry = new Map<string, DocumentSealRecord>();
  }
  return gSeal.__uawPdfSealRegistry;
}

const EPHEMERAL_PDF_SEAL_KEY = crypto.randomBytes(32).toString('hex');

function getPdfSealSigningKey(): string {
  return (
    (process.env.PDF_SEAL_SECRET || '').trim() ||
    (process.env.VAULT_ENCRYPTION_KEY || '').trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    EPHEMERAL_PDF_SEAL_KEY
  );
}

export function computeDocumentSeal(input: {
  title: string;
  subtitle?: string;
  sections: ExportSection[];
  issuer?: string;
  sealId?: string;
  organizationId?: string;
}): DocumentSealRecord {
  const canonicalPayload = JSON.stringify({
    title: input.title,
    subtitle: input.subtitle || '',
    sections: input.sections.map((s) => ({ heading: s.heading || '', body: s.body || '' })),
  });
  const contentSha256 = crypto.createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
  const sealId = input.sealId || `SEAL-${contentSha256.slice(0, 12).toUpperCase()}`;
  const issuedAt = new Date().toISOString();
  const issuer = input.issuer || 'Geniis';
  const hmacSha256 = crypto
    .createHmac('sha256', getPdfSealSigningKey())
    .update(`${sealId}:${contentSha256}:${issuer}`, 'utf8')
    .digest('hex');

  const record: DocumentSealRecord = {
    sealId,
    title: input.title,
    issuer,
    contentSha256,
    hmacSha256,
    issuedAt,
  };
  getSealRegistry().set(sealId, record);

  // Persist seal to Backblaze B2 / S3 object storage so verification survives container restarts
  if (isR2Configured()) {
    void putJsonToStorage(`pdf-seals/${sealId}.json`, record);
  }

  // Only write audit log when a real organization UUID is supplied (never dummy 0000... UUID)
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const admin = getSupabaseAdmin();
  if (admin && input.organizationId && uuidRe.test(input.organizationId)) {
    void Promise.resolve(
      admin.from('audit_logs').insert({
        organization_id: input.organizationId,
        actor_type: 'system',
        actor_id: 'document-exporter',
        action: 'document.pdf_sealed',
        target_type: 'pdf_seal',
        target_id: sealId,
        risk_class: 'A',
        decision: 'approved',
        metadata: record,
      }),
    ).catch((err) => {
      console.warn('[DocumentSeal] Échec audit_logs (non bloquant):', err?.message || err);
    });
  }

  return record;
}

export function verifyDocumentSeal(params: {
  sealId?: string;
  contentSha256?: string;
  hmacSha256?: string;
}): { valid: boolean; seal: DocumentSealRecord | null; reason: string } {
  const registry = getSealRegistry();
  const cleanId = String(params.sealId || '').trim().toUpperCase();
  const cleanHmac = String(params.hmacSha256 || '').trim().toLowerCase();
  const hmacMatches = (presented: string, expected: string) =>
    presented === expected.toLowerCase() || (presented.length >= 32 && expected.toLowerCase().startsWith(presented));

  if (cleanId && registry.has(cleanId)) {
    const rec = registry.get(cleanId)!;
    if (cleanHmac && !hmacMatches(cleanHmac, rec.hmacSha256)) {
      return {
        valid: false,
        seal: null,
        reason: 'Empreinte HMAC non concordante : le document a peut-être été modifié.',
      };
    }
    return {
      valid: true,
      seal: rec,
      reason: `Sceau cryptographique valide (${rec.sealId}) émis le ${new Date(rec.issuedAt).toLocaleString('fr-FR')}.`,
    };
  }
  if (params.contentSha256) {
    const match = Array.from(registry.values()).find(
      (r) => r.contentSha256.toLowerCase() === params.contentSha256!.trim().toLowerCase(),
    );
    if (match) {
      return {
        valid: true,
        seal: match,
        reason: `Document authentifié par empreinte SHA-256 (${match.sealId}).`,
      };
    }
  }
  return {
    valid: false,
    seal: null,
    reason: 'Aucun sceau correspondant enregistré sur cette instance serveur.',
  };
}

export async function verifyDocumentSealPersistent(params: {
  sealId?: string;
  contentSha256?: string;
  hmacSha256?: string;
}): Promise<{ valid: boolean; seal: DocumentSealRecord | null; reason: string }> {
  const memResult = verifyDocumentSeal(params);
  if (memResult.valid || memResult.reason.includes('non concordante')) {
    return memResult;
  }

  const cleanId = String(params.sealId || '').trim().toUpperCase();
  const cleanSha = String(params.contentSha256 || '').trim().toLowerCase();
  const cleanHmac = String(params.hmacSha256 || '').trim().toLowerCase();
  const hmacMatches = (presented: string, expected: string) =>
    presented === expected.toLowerCase() || (presented.length >= 32 && expected.toLowerCase().startsWith(presented));

  // Primary persistent lookup: Backblaze B2 / S3 storage
  if (cleanId && isR2Configured()) {
    const s3Record = await getJsonFromStorage<DocumentSealRecord>(`pdf-seals/${cleanId}.json`);
    if (s3Record && s3Record.sealId) {
      getSealRegistry().set(s3Record.sealId, s3Record);
      if (cleanHmac && !hmacMatches(cleanHmac, s3Record.hmacSha256)) {
        return {
          valid: false,
          seal: null,
          reason: 'Empreinte HMAC non concordante : le document a peut-être été modifié.',
        };
      }
      return {
        valid: true,
        seal: s3Record,
        reason: `Sceau cryptographique valide (${s3Record.sealId}) vérifié sur Backblaze/S3.`,
      };
    }
  }

  const admin = getSupabaseAdmin();
  if (admin && (cleanId || cleanSha)) {
    try {
      let query = admin
        .from('audit_logs')
        .select('metadata')
        .eq('action', 'document.pdf_sealed')
        .order('created_at', { ascending: false })
        .limit(20);
      if (cleanId) {
        query = query.eq('target_id', cleanId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const rec = row.metadata as DocumentSealRecord | undefined;
          if (!rec || !rec.sealId) continue;
          const idMatch = cleanId && rec.sealId.toUpperCase() === cleanId;
          const shaMatch = cleanSha && rec.contentSha256?.toLowerCase() === cleanSha;
          if (idMatch || shaMatch) {
            getSealRegistry().set(rec.sealId, rec);
            if (cleanHmac && !hmacMatches(cleanHmac, rec.hmacSha256)) {
              return {
                valid: false,
                seal: null,
                reason: 'Empreinte HMAC non concordante : le document a peut-être été modifié.',
              };
            }
            return {
              valid: true,
              seal: rec,
              reason: `Sceau cryptographique valide (${rec.sealId}) vérifié en base persistante.`,
            };
          }
        }
      }
    } catch {
      // fall through to stateless HMAC verification
    }
  }

  // Stateless cryptographic HMAC check if caller supplies sealId + contentSha256 + hmacSha256
  if (cleanId && cleanSha && cleanHmac) {
    const issuer = 'Geniis';
    const expectedHmac = crypto
      .createHmac('sha256', getPdfSealSigningKey())
      .update(`${cleanId}:${cleanSha}:${issuer}`, 'utf8')
      .digest('hex');
    if (hmacMatches(cleanHmac, expectedHmac)) {
      return {
        valid: true,
        seal: {
          sealId: cleanId,
          title: 'Document PDF scellé',
          issuer,
          contentSha256: cleanSha,
          hmacSha256: expectedHmac,
          issuedAt: new Date().toISOString(),
        },
        reason: `Sceau cryptographique vérifié par signature HMAC (${cleanId}).`,
      };
    }
  }

  return memResult;
}

export async function exportToPdfBuffer(input: {
  title: string;
  subtitle?: string;
  sections: ExportSection[];
  sealMetadata?: {
    sealId?: string;
    issuer?: string;
    skipSeal?: boolean;
  };
}): Promise<Buffer> {
  const seal = input.sealMetadata?.skipSeal
    ? null
    : computeDocumentSeal({
        title: input.title,
        subtitle: input.subtitle,
        sections: input.sections,
        issuer: input.sealMetadata?.issuer,
        sealId: input.sealMetadata?.sealId,
      });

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

    if (seal) {
      doc.moveDown(0.6);
      doc
        .fontSize(8.5)
        .fillColor('#0F766E')
        .text(
          `Sceau Cryptographique PDF · ID: ${seal.sealId} · Emis le ${new Date(seal.issuedAt).toLocaleString('fr-FR')}`,
        );
      doc
        .fontSize(7.5)
        .fillColor('#475569')
        .text(`SHA-256: ${seal.contentSha256} | HMAC: ${seal.hmacSha256}`);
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
  wb.creator = 'Geniis';
  const sheet = wb.addWorksheet((input.sheetName || 'Export').slice(0, 31));

  const headerRow = sheet.addRow(input.headers);
  headerRow.font = { bold: true };
  for (const r of input.rows) {
    sheet.addRow(r);
  }

  sheet.columns.forEach((col) => {
    col.width = 24;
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
  pptx.author = 'Geniis';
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

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Pure-Node standard ZIP archive builder (Store/Deflate compatible, opens cleanly in macOS/Windows/Linux). */
export function buildZipBuffer(entries: { path: string; content: string | Buffer }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.path.replace(/^\/+/, '').replace(/\.\./g, '_');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const raw = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content || '', 'utf8');
    const compressed = zlib.deflateRawSync(raw);
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const localRecord = Buffer.concat([localHeader, nameBuf, compressed]);
    localParts.push(localRecord);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(Buffer.concat([centralHeader, nameBuf]));
    offset += localRecord.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** Pure-Node geometric studio PNG card fallback when external raster image generation is unavailable. */
export function buildProceduralGraphicPngBuffer(width = 640, height = 360, primaryHex = '#0369A1'): Buffer {
  const cleanHex = primaryHex.replace('#', '');
  const rBase = Number.parseInt(cleanHex.slice(0, 2) || '03', 16) || 3;
  const gBase = Number.parseInt(cleanHex.slice(2, 4) || '69', 16) || 105;
  const bBase = Number.parseInt(cleanHex.slice(4, 6) || 'A1', 16) || 161;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    const fy = y / height;
    for (let x = 0; x < width; x++) {
      const fx = x / width;
      const inCard = x > 36 && x < width - 36 && y > 36 && y < height - 36;
      const inAccentBar = x > 56 && x < 180 && y > 62 && y < 74;
      const p = rowStart + 1 + x * 4;
      if (inAccentBar) {
        raw[p] = rBase;
        raw[p + 1] = gBase;
        raw[p + 2] = bBase;
        raw[p + 3] = 255;
      } else if (inCard) {
        raw[p] = 248;
        raw[p + 1] = 250;
        raw[p + 2] = 252;
        raw[p + 3] = 255;
      } else {
        raw[p] = Math.min(255, Math.round(15 + fx * rBase * 0.45));
        raw[p + 1] = Math.min(255, Math.round(23 + fy * gBase * 0.45));
        raw[p + 2] = Math.min(255, Math.round(42 + (fx + fy) * bBase * 0.3));
        raw[p + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}
