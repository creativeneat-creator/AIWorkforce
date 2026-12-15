import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  DeskDeliverableFile,
  DeskDeliverableFormat,
  DeskDeliverablePreviewPayload,
} from '../../src/shared/types.ts';
import {
  buildProceduralGraphicPngBuffer,
  buildZipBuffer,
  exportToDocxBuffer,
  exportToPdfBuffer,
  exportToPptxBuffer,
  exportToXlsxBuffer,
} from './documentExporter.ts';
import { storeDeskBinaryFile } from './deskFileStorage.ts';

export interface DeliverableBlueprintInput {
  format?: DeskDeliverableFormat;
  filename?: string;
  title: string;
  subtitle?: string;
  summary?: string;
  sections?: { heading?: string; body: string }[];
  headers?: string[];
  rows?: (string | number | boolean | null)[][];
  slides?: { title: string; bullets: string[] }[];
  codeFiles?: { path: string; language?: string; content: string }[];
  visualPrompt?: string;
}

function slugifyName(text: string): string {
  return (
    (text || 'livrable')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'livrable'
  );
}

/**
 * Infère automatiquement les formats réels à produire à partir de la demande et du livrable :
 * - Devis / Contrat / Rapport / Audit / Compte rendu -> .pdf + .docx
 * - Tableau comparatif / Budget / Prévisionnel / Planning chiffré -> .xlsx
 * - Présentation / Pitch / Support -> .pptx
 * - Code / Script / Site / App -> .zip
 * - Visuel / Affiche / Logo / Bannières -> .png
 */
export function inferRequestedDeliverableFormats(
  userPrompt: string,
  deliverableText: string,
): DeskDeliverableFormat[] {
  const hay = `${userPrompt} ${deliverableText}`.toLowerCase();
  const formats: DeskDeliverableFormat[] = [];

  if (/(tableau|comparatif|excel|xlsx|budget|grille|chiffrage|prévisionnel|kpi|facture|inventaire|planning chiffr)/.test(hay)) {
    formats.push('xlsx');
  }
  if (/(présentation|presentation|slide|diapo|powerpoint|pptx|pitch|deck|soutenance)/.test(hay)) {
    formats.push('pptx');
  }
  if (/(code|script|html|css|typescript|react|api|application|développ|correctif|patch|zip|archive)/.test(hay)) {
    formats.push('zip');
  }
  if (/(visuel|affiche|logo|bannière|banner|illustration|image|maquette visuelle|flyer|poster|miniature)/.test(hay)) {
    formats.push('png');
  }
  if (/(word|docx|contrat|lettre|courrier|statuts|procès-verbal|compte rendu|cahier des charges)/.test(hay)) {
    formats.push('docx');
  }
  if (formats.length === 0 || /(rapport|devis|audit|bilan|compte rendu|pdf|contrat|analyse|fiche|synthèse)/.test(hay)) {
    if (!formats.includes('pdf')) formats.unshift('pdf');
  }

  return Array.from(new Set(formats)).slice(0, 3);
}

async function generateVisualPngBuffer(prompt: string, primaryColor = '#0369A1'): Promise<Buffer> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (apiKey && prompt.trim().length > 6) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: `Clean modern corporate graphic design deliverable: ${prompt.slice(0, 400)}. Crisp composition, editorial contrast, no gibberish text.`,
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: '16:9' },
        },
      });
      const b64 = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
      if (b64) {
        return Buffer.from(b64, 'base64');
      }
    } catch {
      // Fallback gracefully to procedural studio PNG card
    }
  }
  return buildProceduralGraphicPngBuffer(640, 360, primaryColor);
}

/**
 * Usine à Livrables Directement Téléchargeables :
 * Génère réellement les fichiers binaires (.pdf, .docx, .xlsx, .pptx, .png, .zip)
 * avec métadonnées complètes pour les boutons « Voir », « Télécharger » et « Demander des corrections ».
 */
export async function buildDeliverableArtifact(params: {
  organizationId: string;
  agentName: string;
  agentRole: string;
  spec: DeliverableBlueprintInput;
}): Promise<DeskDeliverableFile> {
  const { organizationId, agentName, agentRole, spec } = params;
  const format: DeskDeliverableFormat = spec.format || 'pdf';
  const baseName = slugifyName(spec.filename || spec.title);
  const filename = spec.filename && spec.filename.includes('.') ? spec.filename : `${baseName}.${format}`;
  const subtitle = spec.subtitle || `Produit par ${agentName} (${agentRole}) · ${new Date().toLocaleDateString('fr-FR')}`;

  const defaultSections =
    spec.sections && spec.sections.length > 0
      ? spec.sections
      : [
          {
            heading: spec.title,
            body: spec.summary || 'Livrable opérationnel généré par le poste agent.',
          },
        ];

  let buffer: Buffer;
  let mimeType = 'application/pdf';
  let previewKind: DeskDeliverableFile['previewKind'] = 'document';
  const previewPayload: DeskDeliverablePreviewPayload = {};

  if (format === 'docx') {
    buffer = await exportToDocxBuffer({
      title: spec.title,
      subtitle,
      sections: defaultSections,
    });
    mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    previewKind = 'document';
    previewPayload.sections = defaultSections;
  } else if (format === 'xlsx') {
    const headers =
      spec.headers && spec.headers.length > 0
        ? spec.headers
        : ['Élément / Lot', 'Description', 'Indicateur / Montant', 'Statut'];
    const rows =
      spec.rows && spec.rows.length > 0
        ? spec.rows
        : defaultSections.map((s, idx) => [
            s.heading || `Ligne ${idx + 1}`,
            s.body.slice(0, 160),
            'À valider',
            'Prêt',
          ]);
    buffer = await exportToXlsxBuffer({
      sheetName: spec.title.slice(0, 28) || 'Tableau',
      headers,
      rows,
    });
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    previewKind = 'table';
    previewPayload.headers = headers;
    previewPayload.rows = rows;
  } else if (format === 'pptx') {
    const slides =
      spec.slides && spec.slides.length > 0
        ? spec.slides
        : defaultSections.map((s, idx) => ({
            title: s.heading || `Partie ${idx + 1}`,
            bullets: s.body
              .split(/\n|(?<=[.!?])\s+/)
              .map((l) => l.trim())
              .filter(Boolean)
              .slice(0, 5),
          }));
    buffer = await exportToPptxBuffer({
      title: spec.title,
      subtitle,
      slides,
    });
    mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    previewKind = 'slides';
    previewPayload.slides = slides;
  } else if (format === 'zip') {
    const codeFiles =
      spec.codeFiles && spec.codeFiles.length > 0
        ? spec.codeFiles
        : [
            {
              path: 'README.md',
              language: 'markdown',
              content: `# ${spec.title}\n\n${subtitle}\n\n${defaultSections.map((s) => `## ${s.heading || 'Note'}\n\n${s.body}`).join('\n\n')}`,
            },
          ];
    buffer = buildZipBuffer(codeFiles.map((f) => ({ path: f.path, content: f.content })));
    mimeType = 'application/zip';
    previewKind = 'code_zip';
    previewPayload.codeFiles = codeFiles;
  } else if (format === 'png') {
    buffer = await generateVisualPngBuffer(spec.visualPrompt || `${spec.title} — ${spec.summary || ''}`);
    mimeType = 'image/png';
    previewKind = 'image';
    previewPayload.imageDataUrl = `data:image/png;base64,${buffer.toString('base64')}`;
  } else {
    buffer = await exportToPdfBuffer({
      title: spec.title,
      subtitle,
      sections: defaultSections,
    });
    mimeType = 'application/pdf';
    previewKind = 'document';
    previewPayload.sections = defaultSections;
  }

  const stored = await storeDeskBinaryFile({
    organizationId,
    category: format === 'pdf' ? 'pdf' : 'deliverable',
    filename,
    mimeType,
    buffer,
    previewMeta: {
      title: spec.title,
      previewKind,
      summary: spec.summary || defaultSections[0]?.body.slice(0, 220),
      payload: previewPayload,
    },
  });

  return {
    id: crypto.randomUUID(),
    fileKey: stored.fileKey,
    filename,
    format,
    mimeType,
    sizeBytes: buffer.byteLength,
    viewUrl: stored.fileUrl,
    downloadUrl: stored.downloadUrl,
    previewUrl: stored.previewUrl,
    previewTitle: spec.title,
    previewKind,
    previewSummary: spec.summary || defaultSections[0]?.body.slice(0, 220),
    previewPayload,
    createdAt: new Date().toISOString(),
  };
}
