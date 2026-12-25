import crypto from 'node:crypto';
import express from 'express';
import {
  CUT_MOTION_TEMPLATES,
  type CutAspectRatio,
  type CutCaptionPosition,
  type CutCaptionStyle,
  type CutEngineCloudStatus,
  type CutMotionTemplateId,
  type CutTranscriptSegment,
  type ViralStyleDna,
} from '../../src/shared/cutEngineTypes.ts';
import { repository } from '../services/repository.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from '../services/unifiedAiBrain.ts';

export const cutEngineRouter = express.Router();

const VALID_TEMPLATES = new Set<CutMotionTemplateId>(CUT_MOTION_TEMPLATES.map((t) => t.id));
const VALID_ASPECTS = new Set<CutAspectRatio>(['9:16', '4:5', '1:1', '16:9']);
const VALID_CAPTION_STYLES = new Set<CutCaptionStyle>([
  'highlight_word',
  'box_clean',
  'outline_bold',
  'minimal',
]);
const VALID_CAPTION_POS = new Set<CutCaptionPosition>(['bottom', 'center', 'top']);

function isCloudWorkerEnabled(): boolean {
  const raw = String(process.env.CUT_ENGINE_CLOUD_ENABLED || '').trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

function getCloudWorkerUrl(): string | null {
  const raw = String(process.env.CUT_ENGINE_CLOUD_WORKER_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function getCloudStatus(): CutEngineCloudStatus {
  const enabled = isCloudWorkerEnabled();
  const configured = Boolean(getCloudWorkerUrl() && String(process.env.CUT_ENGINE_CLOUD_WORKER_SECRET || '').trim());
  return {
    cloudEnabled: enabled,
    cloudConfigured: configured,
    browserExportReady: true,
    mode: enabled && configured ? 'hybrid_ready' : 'browser_only',
  };
}

async function ensureOrgAccess(req: AuthenticatedRequest, organizationId: string) {
  if (!organizationId) throw new Error('Identifiant d’organisation requis.');
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, organizationId);
  }
}

function safeHexColor(val: unknown, fallback: string): string {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function clamp(num: number, min: number, max: number): number {
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

cutEngineRouter.get('/cut-engine/status', verifySupabaseAuth, (_req, res) => {
  res.json({ ok: true, status: getCloudStatus() });
});

// 1. Générer / ajuster un plan de montage complet à partir d'instructions en langage naturel
cutEngineRouter.post(
  '/cut-engine/generate-plan',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);

      const instruction = String(req.body?.instruction || '').trim().slice(0, 1500);
      const sourceDurationSec = clamp(Number(req.body?.sourceDurationSec || 30), 1, 3600);
      const brandName = String(req.body?.brandName || 'Ma Marque').trim().slice(0, 80);
      const incomingSegments: CutTranscriptSegment[] = Array.isArray(req.body?.segments)
        ? req.body.segments.slice(0, 120)
        : [];
      const currentTemplateId = String(req.body?.currentTemplateId || 'punchy_viral');
      const currentAspect = String(req.body?.currentAspect || '9:16');

      if (!instruction) {
        res.status(400).json({ error: 'Décrivez le style de montage souhaité.' });
        return;
      }

      const compactSegments = incomingSegments.map((s) => ({
        id: String(s.id || ''),
        startSec: Number(s.startSec || 0),
        endSec: Number(s.endSec || 0),
        text: String(s.text || '').slice(0, 220),
        deleted: Boolean(s.deleted),
      }));

      const prompt = [
        'Tu es un directeur artistique et monteur vidéo viral d’élite.',
        `Marque : "${brandName}"`,
        `Durée source : ${sourceDurationSec}s`,
        `Format actuel : ${currentAspect} | Template actuel : ${currentTemplateId}`,
        `Instruction de l’utilisateur : "${instruction}"`,
        compactSegments.length > 0
          ? `Séquences actuelles (JSON) : ${JSON.stringify(compactSegments)}`
          : 'Aucune séquence transcrites pour le moment : propose aussi 3 à 5 séquences rythmant la vidéo.',
        '',
        'Réponds UNIQUEMENT en JSON valide (sans markdown) avec exactement ces clés :',
        '{',
        '  "title": string (court),',
        '  "aspectRatio": "9:16" | "4:5" | "1:1" | "16:9",',
        '  "templateId": "punchy_viral" | "minimal_luxury" | "podcast_pro" | "ecommerce_boost" | "edu_dynamic" | "news_flash",',
        '  "hookTitle": string (max 55 caractères, très accrocheur),',
        '  "hookDurationSec": number (entre 2 et 5),',
        '  "outroCta": string (max 45 caractères),',
        '  "captionStyle": "highlight_word" | "box_clean" | "outline_bold" | "minimal",',
        '  "captionPosition": "bottom" | "center" | "top",',
        '  "accentColor": string (hex #RRGGBB),',
        '  "zoomStrength": number (entre 0 et 0.12),',
        '  "showProgressBar": boolean,',
        '  "showAudioPulse": boolean,',
        '  "segments": [{ "id": string, "startSec": number, "endSec": number, "text": string, "deleted": boolean, "emphasisWord": string, "zoomBoost": number }],',
        '  "socialCopy": { "caption": string, "hashtags": string[], "hookVariants": string[] },',
        '  "directorSummary": string (1 phrase simple en français expliquant tes choix)',
        '}',
      ].join('\n');

      const ai = await generateUnifiedAiTextOrJson({
        organizationId,
        userId: req.authUser?.id,
        prompt,
        jsonMode: true,
        maxTokens: 1600,
        roleDomain: 'creative_media',
        operationLabel: 'Geniis Cut Engine · Plan de montage',
        agentName: req.body?.agentName ? String(req.body.agentName).slice(0, 80) : 'Monteur Vidéo IA',
      });

      const parsed = parseJsonSafely<Record<string, any>>(ai.text, {});
      const templateId: CutMotionTemplateId = VALID_TEMPLATES.has(parsed.templateId)
        ? parsed.templateId
        : VALID_TEMPLATES.has(currentTemplateId as CutMotionTemplateId)
          ? (currentTemplateId as CutMotionTemplateId)
          : 'punchy_viral';
      const aspectRatio: CutAspectRatio = VALID_ASPECTS.has(parsed.aspectRatio)
        ? parsed.aspectRatio
        : VALID_ASPECTS.has(currentAspect as CutAspectRatio)
          ? (currentAspect as CutAspectRatio)
          : '9:16';

      const sanitizedSegments: CutTranscriptSegment[] = Array.isArray(parsed.segments)
        ? parsed.segments
            .slice(0, 100)
            .map((seg: any, idx: number) => {
              const startSec = clamp(Number(seg?.startSec ?? 0), 0, sourceDurationSec);
              const endSec = clamp(Number(seg?.endSec ?? Math.min(sourceDurationSec, startSec + 3)), 0, sourceDurationSec);
              if (endSec <= startSec + 0.05) return null;
              return {
                id: String(seg?.id || `seg_${idx + 1}`).slice(0, 40),
                startSec: Number(startSec.toFixed(2)),
                endSec: Number(endSec.toFixed(2)),
                text: String(seg?.text || '').trim().slice(0, 260),
                deleted: Boolean(seg?.deleted),
                emphasisWord: seg?.emphasisWord ? String(seg.emphasisWord).trim().slice(0, 40) : undefined,
                zoomBoost: clamp(Number(seg?.zoomBoost ?? 1.04), 1, 1.15),
              };
            })
            .filter(Boolean) as CutTranscriptSegment[]
        : [];

      res.json({
        ok: true,
        planPatch: {
          title: parsed.title ? String(parsed.title).trim().slice(0, 80) : undefined,
          aspectRatio,
          templateId,
          hookTitle: parsed.hookTitle ? String(parsed.hookTitle).trim().slice(0, 80) : undefined,
          hookDurationSec: clamp(Number(parsed.hookDurationSec ?? 3.2), 1.5, Math.min(6, sourceDurationSec)),
          outroCta: parsed.outroCta ? String(parsed.outroCta).trim().slice(0, 60) : undefined,
          captionStyle: VALID_CAPTION_STYLES.has(parsed.captionStyle) ? parsed.captionStyle : 'highlight_word',
          captionPosition: VALID_CAPTION_POS.has(parsed.captionPosition) ? parsed.captionPosition : 'center',
          accentColor: safeHexColor(parsed.accentColor, '#facc15'),
          zoomStrength: clamp(Number(parsed.zoomStrength ?? 0.07), 0, 0.14),
          showProgressBar: parsed.showProgressBar !== false,
          showAudioPulse: Boolean(parsed.showAudioPulse),
          segments: sanitizedSegments.length > 0 ? sanitizedSegments : undefined,
          socialCopy: parsed.socialCopy
            ? {
                caption: String(parsed.socialCopy.caption || '').trim().slice(0, 500),
                hashtags: Array.isArray(parsed.socialCopy.hashtags)
                  ? parsed.socialCopy.hashtags.slice(0, 12).map((h: any) => String(h).trim().slice(0, 32))
                  : [],
                hookVariants: Array.isArray(parsed.socialCopy.hookVariants)
                  ? parsed.socialCopy.hookVariants.slice(0, 5).map((h: any) => String(h).trim().slice(0, 90))
                  : [],
              }
            : undefined,
        },
        directorSummary:
          String(parsed.directorSummary || '').trim().slice(0, 260) ||
          'Plan de montage mis à jour avec rythme dynamique, accroche forte et habillage adapté.',
        modelDisplayName: ai.modelDisplayName,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Impossible de générer le plan de montage.' });
    }
  },
);

// 2. Analyse "ADN Viral" à partir d'images clés extraites côté navigateur (0 upload vidéo lourd)
cutEngineRouter.post(
  '/cut-engine/analyze-style',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);

      const referenceNote = String(req.body?.referenceNote || '').trim().slice(0, 800);
      const rawFrames: string[] = Array.isArray(req.body?.keyframesBase64)
        ? req.body.keyframesBase64.slice(0, 6)
        : [];
      const refDurationSec = clamp(Number(req.body?.referenceDurationSec || 0), 0, 3600);

      const contentsParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      for (const frame of rawFrames) {
        if (typeof frame !== 'string') continue;
        const m = frame.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!m) continue;
        const data = m[2];
        if (data.length > 900_000) continue; // ~650 Ko max par image clé
        contentsParts.push({
          inlineData: {
            mimeType: m[1] === 'image/jpg' ? 'image/jpeg' : m[1],
            data,
          },
        });
      }

      const instructionText = [
        'Tu es expert en rétention vidéo et direction artistique pour réseaux sociaux (TikTok, Reels, Shorts, LinkedIn).',
        refDurationSec > 0 ? `Durée estimée de la vidéo de référence : ${refDurationSec}s.` : '',
        referenceNote ? `Notes de l’utilisateur sur le style recherché : "${referenceNote}"` : '',
        contentsParts.length > 0
          ? `Analyse attentivement les ${contentsParts.length} images clés ci-jointes (cadrage, couleurs dominantes, sous-titres, lumière, énergie visuelle).`
          : 'Déduis une recette virale complète à partir de la description.',
        '',
        'Réponds UNIQUEMENT en JSON valide (sans markdown) :',
        '{',
        '  "name": string (nom créatif de la recette, ex. "Impact Studio Doré"),',
        '  "recommendedTemplate": "punchy_viral" | "minimal_luxury" | "podcast_pro" | "ecommerce_boost" | "edu_dynamic" | "news_flash",',
        '  "recommendedAspect": "9:16" | "4:5" | "1:1" | "16:9",',
        '  "pacingLabel": string (ex. "Ultra-rapide" / "Fluide & Posé" / "Énergique"),',
        '  "avgCutSec": number (entre 1.2 et 6),',
        '  "hookFormula": string (courte formule d’accroche recommandée),',
        '  "captionStyle": "highlight_word" | "box_clean" | "outline_bold" | "minimal",',
        '  "captionPosition": "bottom" | "center" | "top",',
        '  "accentColor": string (#RRGGBB),',
        '  "zoomStrength": number (entre 0 et 0.12),',
        '  "visualNotes": string[] (2 à 4 observations visuelles),',
        '  "recommendedTips": string[] (2 à 4 conseils pratiques pour reproduire ce rendu)',
        '}',
      ]
        .filter(Boolean)
        .join('\n');

      contentsParts.push({ text: instructionText });

      const ai = await generateUnifiedAiTextOrJson({
        organizationId,
        userId: req.authUser?.id,
        prompt: instructionText,
        contentsParts,
        jsonMode: true,
        maxTokens: 900,
        roleDomain: 'creative_media',
        operationLabel: 'Geniis Cut Engine · Analyse ADN Viral',
      });

      const parsed = parseJsonSafely<Record<string, any>>(ai.text, {});
      const dna: ViralStyleDna = {
        name: String(parsed.name || 'Recette Virale Dynamique').trim().slice(0, 70),
        recommendedTemplate: VALID_TEMPLATES.has(parsed.recommendedTemplate)
          ? parsed.recommendedTemplate
          : 'punchy_viral',
        recommendedAspect: VALID_ASPECTS.has(parsed.recommendedAspect)
          ? parsed.recommendedAspect
          : '9:16',
        pacingLabel: String(parsed.pacingLabel || 'Dynamique').trim().slice(0, 40),
        avgCutSec: clamp(Number(parsed.avgCutSec ?? 2.4), 1, 10),
        hookFormula: String(parsed.hookFormula || 'Promesse chiffrée dès les 2 premières secondes')
          .trim()
          .slice(0, 140),
        captionStyle: VALID_CAPTION_STYLES.has(parsed.captionStyle)
          ? parsed.captionStyle
          : 'highlight_word',
        captionPosition: VALID_CAPTION_POS.has(parsed.captionPosition)
          ? parsed.captionPosition
          : 'center',
        accentColor: safeHexColor(parsed.accentColor, '#facc15'),
        zoomStrength: clamp(Number(parsed.zoomStrength ?? 0.07), 0, 0.14),
        visualNotes: Array.isArray(parsed.visualNotes)
          ? parsed.visualNotes.slice(0, 5).map((s: any) => String(s).trim().slice(0, 160))
          : ['Cadrage vertical centré sur le sujet principal.'],
        recommendedTips: Array.isArray(parsed.recommendedTips)
          ? parsed.recommendedTips.slice(0, 5).map((s: any) => String(s).trim().slice(0, 160))
          : ['Coupez les temps morts pour maintenir une forte rétention.'],
      };

      res.json({ ok: true, viralDna: dna, modelDisplayName: ai.modelDisplayName });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Analyse du style impossible pour le moment.' });
    }
  },
);

// 3. Transcription audio légère (extrait audio compressé côté navigateur)
cutEngineRouter.post(
  '/cut-engine/transcribe',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);

      const audioDataUrl = String(req.body?.audioDataUrl || '');
      const durationSec = clamp(Number(req.body?.durationSec || 30), 1, 900);
      const language = String(req.body?.language || 'fr').slice(0, 10);

      const m = audioDataUrl.match(
        /^data:(audio\/(?:wav|mpeg|mp3|webm|ogg|mp4|x-m4a|m4a));base64,([A-Za-z0-9+/=]+)$/,
      );
      if (!m) {
        res.status(400).json({ error: 'Format audio invalide. Extrayez l’audio depuis votre vidéo.' });
        return;
      }
      if (m[2].length > 5_200_000) {
        res.status(413).json({
          error: 'Piste audio trop lourde pour la transcription express. Utilisez une vidéo de moins de 3 minutes.',
        });
        return;
      }

      const mimeType = m[1] === 'audio/mp3' ? 'audio/mpeg' : m[1] === 'audio/m4a' ? 'audio/mp4' : m[1];
      const prompt = [
        `Transcris fidèlement cette piste audio en ${language} (durée totale : ${durationSec.toFixed(1)} secondes).`,
        'Découpe en phrases courtes idéales pour des sous-titres dynamiques (3 à 7 mots max ou phrases naturelles courtes).',
        'Repère les silences/hésitations longues (isSilence: true) si présentes.',
        'Réponds UNIQUEMENT en JSON valide :',
        '{ "segments": [{ "startSec": number, "endSec": number, "text": string, "emphasisWord": string, "isSilence": boolean }] }',
      ].join('\n');

      const ai = await generateUnifiedAiTextOrJson({
        organizationId,
        userId: req.authUser?.id,
        prompt,
        contentsParts: [
          { inlineData: { mimeType, data: m[2] } },
          { text: prompt },
        ],
        jsonMode: true,
        maxTokens: 2000,
        roleDomain: 'creative_media',
        operationLabel: 'Geniis Cut Engine · Transcription Magic',
      });

      const parsed = parseJsonSafely<{ segments?: any[] }>(ai.text, {});
      const segments: CutTranscriptSegment[] = (parsed.segments || [])
        .slice(0, 120)
        .map((seg, idx) => {
          const startSec = clamp(Number(seg?.startSec ?? 0), 0, durationSec);
          const endSec = clamp(Number(seg?.endSec ?? Math.min(durationSec, startSec + 2.5)), 0, durationSec);
          if (endSec <= startSec + 0.05) return null;
          const isSilence = Boolean(seg?.isSilence);
          return {
            id: `tr_${idx + 1}`,
            startSec: Number(startSec.toFixed(2)),
            endSec: Number(endSec.toFixed(2)),
            text: String(seg?.text || (isSilence ? '[Silence]' : '')).trim().slice(0, 240),
            deleted: isSilence,
            isSilence,
            emphasisWord: seg?.emphasisWord ? String(seg.emphasisWord).trim().slice(0, 40) : undefined,
            zoomBoost: idx === 0 ? 1.08 : idx % 3 === 0 ? 1.05 : 1,
          };
        })
        .filter(Boolean) as CutTranscriptSegment[];

      if (segments.length === 0) {
        res.status(422).json({
          error: 'Aucune parole claire détectée sur cette piste audio. Vous pouvez saisir vos sous-titres manuellement.',
        });
        return;
      }

      res.json({ ok: true, segments, modelDisplayName: ai.modelDisplayName });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Transcription indisponible pour le moment.' });
    }
  },
);

// 4. Relais futur vers le worker FFmpeg Oracle Cloud (derrière feature flag)
cutEngineRouter.post(
  '/cut-engine/cloud-render',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      await ensureOrgAccess(req, organizationId);

      const workerUrl = getCloudWorkerUrl();
      const workerSecret = String(process.env.CUT_ENGINE_CLOUD_WORKER_SECRET || '').trim();
      if (!isCloudWorkerEnabled() || !workerUrl || !workerSecret) {
        res.status(503).json({
          ok: false,
          mode: 'browser_only',
          error:
            'Le rendu Cloud n’est pas encore activé sur cette instance. Utilisez l’export MP4 navigateur gratuit — le même plan sera pris en charge automatiquement dès que le worker serveur sera branché.',
        });
        return;
      }

      const rawBody = JSON.stringify({
        organizationId,
        userId: req.authUser?.id || 'preview-user',
        plan: req.body?.plan || {},
        sourceAssetUrl: req.body?.sourceAssetUrl || null,
      });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID();
      const signature = crypto
        .createHmac('sha256', workerSecret)
        .update(`${timestamp}.${nonce}.${rawBody}`, 'utf8')
        .digest('hex');

      const upstream = await fetch(`${workerUrl}/v1/render`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Geniis-Timestamp': timestamp,
          'X-Geniis-Nonce': nonce,
          'X-Geniis-Signature': `sha256=${signature}`,
        },
        body: rawBody,
        signal: AbortSignal.timeout(15_000),
      });

      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          error: data?.error || 'Le worker de rendu Cloud a refusé la tâche.',
        });
        return;
      }
      res.status(202).json({ ok: true, mode: 'hybrid_ready', job: data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de l’envoi vers le worker Cloud.' });
    }
  },
);
