import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_MEDIA_AI_MODELS,
  estimateMediaJobCost,
  resolveEffectiveMediaModel,
  type MediaAiModelSpec,
  type MediaAiPricingOverride,
  type MediaAiProviderId,
  type MediaGenerationJobRecord,
} from '../../src/shared/mediaAiCatalog.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';
import { repository } from './repository.ts';
import { recordFinanceSplitEntry } from './adminAiCatalogStore.ts';
import {
  createSignedReadUrlR2,
  deleteObjectFromR2,
  getJsonFromStorage,
  isR2Configured,
  putJsonToStorage,
  uploadBufferToR2,
} from './r2.ts';
import {
  getDualStorageStatus,
  isBackblazeConfigured,
  isCloudflareConfigured,
} from './cloudflareStore.ts';

const MEDIA_PROVIDERS_VAULT_PREFIX = 'media_ai_provider_';
const MEDIA_OVERRIDES_VAULT_ID = 'media_ai_pricing_overrides_v1';
const DEFAULT_RETENTION_DAYS = 14;
const MAX_JOBS_PER_ORG = 120;

const memoryOverrides = new Map<string, MediaAiPricingOverride>();
let overridesLoaded = false;
const memoryOrgJobs = new Map<string, MediaGenerationJobRecord[]>();
const memoryProviderKeys = new Map<MediaAiProviderId, string>();

function sanitizeOrgId(orgId: string): string {
  return String(orgId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'default';
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugify(raw: string): string {
  return (
    String(raw || 'media')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'media'
  );
}

/**
 * Validates external URLs against SSRF (strictly HTTPS, blocks private/loopback/metadata IPs).
 */
export function assertSafeExternalHttpsUrl(rawUrl: string, label = 'URL média'): string {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned) {
    throw new Error(`${label} vide.`);
  }
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(`${label} invalide.`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`${label} doit utiliser HTTPS.`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error(`${label} pointe vers une adresse interne non autorisée.`);
  }
  return parsed.toString();
}

function maskKey(value?: string | null): string {
  const v = String(value || '').trim();
  if (!v) return '';
  if (v.length <= 8) return `${v.slice(0, 2)}••••${v.slice(-2)}`;
  return `${v.slice(0, 4)}••••${v.slice(-4)}`;
}

async function ensureOverridesLoaded(): Promise<void> {
  if (overridesLoaded) return;
  try {
    const raw = await readVaultSecret({
      organizationId: 'PLATFORM_ADMIN',
      kind: 'platform_secret',
      targetId: MEDIA_OVERRIDES_VAULT_ID,
    });
    if (raw) {
      const list = JSON.parse(raw) as MediaAiPricingOverride[];
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item?.modelId) memoryOverrides.set(item.modelId, item);
        }
      }
    }
  } catch {
    // Non-blocking: default catalog pricing applies
  }
  overridesLoaded = true;
}

async function persistOverrides(): Promise<void> {
  const list = Array.from(memoryOverrides.values());
  await storeVaultSecret({
    organizationId: 'PLATFORM_ADMIN',
    kind: 'platform_secret',
    targetId: MEDIA_OVERRIDES_VAULT_ID,
    plaintext: JSON.stringify(list),
  }).catch(() => undefined);
}

export async function readMediaProviderKey(provider: MediaAiProviderId): Promise<{
  apiKey: string;
  source: 'admin_vault' | 'env' | 'none';
}> {
  if (provider === 'local_script') {
    return { apiKey: 'local', source: 'env' };
  }
  if (provider === 'google_image') {
    const envGemini = (process.env.GEMINI_API_KEY || '').trim();
    return envGemini ? { apiKey: envGemini, source: 'env' } : { apiKey: '', source: 'none' };
  }

  const cached = memoryProviderKeys.get(provider);
  if (cached) return { apiKey: cached, source: 'admin_vault' };

  try {
    const fromVault = await readVaultSecret({
      organizationId: 'PLATFORM_ADMIN',
      kind: 'platform_secret',
      targetId: `${MEDIA_PROVIDERS_VAULT_PREFIX}${provider}`,
    });
    if (fromVault && fromVault.trim()) {
      memoryProviderKeys.set(provider, fromVault.trim());
      return { apiKey: fromVault.trim(), source: 'admin_vault' };
    }
  } catch {
    // continue to env fallback
  }

  const envVar = provider === 'fal_ai' ? process.env.FAL_KEY : process.env.REPLICATE_API_TOKEN;
  const trimmed = (envVar || '').trim();
  return trimmed ? { apiKey: trimmed, source: 'env' } : { apiKey: '', source: 'none' };
}

export async function saveMediaProviderKey(
  provider: Exclude<MediaAiProviderId, 'local_script' | 'google_image'>,
  apiKey: string,
): Promise<{ provider: MediaAiProviderId; hasKey: boolean; keyMasked: string }> {
  const clean = String(apiKey || '').trim();
  if (!clean) {
    memoryProviderKeys.delete(provider);
    await storeVaultSecret({
      organizationId: 'PLATFORM_ADMIN',
      kind: 'platform_secret',
      targetId: `${MEDIA_PROVIDERS_VAULT_PREFIX}${provider}`,
      plaintext: '',
    }).catch(() => undefined);
    return { provider, hasKey: false, keyMasked: '' };
  }
  if (clean.length < 8 || clean.length > 512) {
    throw new Error('Clé API invalide (longueur attendue : 8 à 512 caractères).');
  }
  memoryProviderKeys.set(provider, clean);
  await storeVaultSecret({
    organizationId: 'PLATFORM_ADMIN',
    kind: 'platform_secret',
    targetId: `${MEDIA_PROVIDERS_VAULT_PREFIX}${provider}`,
    plaintext: clean,
  });
  return { provider, hasKey: true, keyMasked: maskKey(clean) };
}

export async function listMediaProviderStatuses() {
  const providers: Array<{
    provider: MediaAiProviderId;
    label: string;
    portalUrl: string;
    envVarHint: string;
    hasKey: boolean;
    source: 'admin_vault' | 'env' | 'none';
    keyMasked: string;
  }> = [];

  const meta: Array<{
    provider: MediaAiProviderId;
    label: string;
    portalUrl: string;
    envVarHint: string;
  }> = [
    {
      provider: 'fal_ai',
      label: 'fal.ai (Images HD, Vidéos Kling/Wan/Veo, Avatar, 3D, Musique)',
      portalUrl: 'https://fal.ai/dashboard/keys',
      envVarHint: 'FAL_KEY',
    },
    {
      provider: 'replicate',
      label: 'Replicate (Relais secondaire Image/Vidéo/Audio/3D)',
      portalUrl: 'https://replicate.com/account/api-tokens',
      envVarHint: 'REPLICATE_API_TOKEN',
    },
    {
      provider: 'google_image',
      label: 'Google Gemini Image HD (déjà intégré)',
      portalUrl: 'https://aistudio.google.com/apikey',
      envVarHint: 'GEMINI_API_KEY',
    },
    {
      provider: 'local_script',
      label: 'Scripts locaux PC (Blender .py & Premiere/DaVinci .xml · 0 cr.)',
      portalUrl: '',
      envVarHint: 'Intégré',
    },
  ];

  for (const m of meta) {
    const resolved = await readMediaProviderKey(m.provider);
    providers.push({
      ...m,
      hasKey: Boolean(resolved.apiKey),
      source: resolved.source,
      keyMasked: m.provider === 'local_script' ? 'Actif' : maskKey(resolved.apiKey),
    });
  }
  return providers;
}

export async function listEffectiveMediaModels(includeDisabled = false): Promise<MediaAiModelSpec[]> {
  await ensureOverridesLoaded();
  return DEFAULT_MEDIA_AI_MODELS.map((base) =>
    resolveEffectiveMediaModel(base, memoryOverrides.get(base.id)),
  ).filter((m) => includeDisabled || m.isEnabled);
}

export async function upsertMediaPricingOverride(
  override: MediaAiPricingOverride,
): Promise<MediaAiModelSpec> {
  await ensureOverridesLoaded();
  const base = DEFAULT_MEDIA_AI_MODELS.find((m) => m.id === override.modelId);
  if (!base) {
    throw new Error('Modèle média introuvable.');
  }
  const existing = memoryOverrides.get(base.id) || { modelId: base.id };
  const merged: MediaAiPricingOverride = {
    modelId: base.id,
    isEnabled: typeof override.isEnabled === 'boolean' ? override.isEnabled : existing.isEnabled,
    wholesaleCostEurPerUnit:
      typeof override.wholesaleCostEurPerUnit === 'number' && override.wholesaleCostEurPerUnit >= 0
        ? Number(override.wholesaleCostEurPerUnit.toFixed(5))
        : existing.wholesaleCostEurPerUnit,
    markupPercent:
      typeof override.markupPercent === 'number' && override.markupPercent >= 0
        ? Math.round(override.markupPercent)
        : existing.markupPercent,
    eurPerCredit:
      typeof override.eurPerCredit === 'number' && override.eurPerCredit >= 0.005
        ? Number(override.eurPerCredit.toFixed(4))
        : existing.eurPerCredit,
  };
  memoryOverrides.set(base.id, merged);
  await persistOverrides();
  return resolveEffectiveMediaModel(base, merged);
}

export function getMediaStorageOverview() {
  const dual = getDualStorageStatus();
  return {
    primaryDefault: 'backblaze_b2' as const,
    secondaryFallback: 'cloudflare_r2' as const,
    activeUploadProvider: dual.activeUploadProvider,
    supabaseMediaBlocked: true as const,
    backblazeConfigured: isBackblazeConfigured(),
    cloudflareConfigured: isCloudflareConfigured(),
    backblazeEnabled: dual.providers.backblaze_b2.enabled,
    cloudflareEnabled: dual.providers.cloudflare_r2.enabled,
    retentionDaysDefault: DEFAULT_RETENTION_DAYS,
  };
}

function jobsIndexKey(orgId: string): string {
  return `orgs/${sanitizeOrgId(orgId)}/media-studio/jobs-index.json`;
}

export async function listOrgMediaJobs(orgId: string): Promise<MediaGenerationJobRecord[]> {
  const key = sanitizeOrgId(orgId);
  const inMem = memoryOrgJobs.get(key);
  if (inMem && inMem.length > 0) return inMem;

  if (isR2Configured()) {
    const stored = await getJsonFromStorage<MediaGenerationJobRecord[]>(jobsIndexKey(key));
    if (Array.isArray(stored)) {
      memoryOrgJobs.set(key, stored);
      return stored;
    }
  }
  return inMem || [];
}

async function saveOrgMediaJobs(orgId: string, jobs: MediaGenerationJobRecord[]): Promise<void> {
  const key = sanitizeOrgId(orgId);
  const trimmed = jobs.slice(0, MAX_JOBS_PER_ORG);
  memoryOrgJobs.set(key, trimmed);
  if (isR2Configured()) {
    // Stored as compact gzip JSON on Backblaze B2 (primary) / Cloudflare R2 (secondary) — 0 bytes in Supabase
    await putJsonToStorage(jobsIndexKey(key), trimmed).catch(() => false);
  }
}

function buildBlenderPythonScript(prompt: string, title: string): string {
  const safeTitle = String(title || 'Scene_Geniis').replace(/["'\\\n\r]/g, ' ').slice(0, 60);
  const safePrompt = String(prompt || '').replace(/["'\\\n\r]/g, ' ').slice(0, 220);
  return `"""
Geniis — Script Blender Python (.py)
Projet : ${safeTitle}
Brief  : ${safePrompt}
Compatibilité : Blender 3.6+ / 4.x (CPU ou GPU local gratuit)
Exécution : blender --background --python "${slugify(safeTitle)}.py"
"""
import bpy
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
scene.cycles.samples = 64
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.frame_start = 1
scene.frame_end = 120

# Sol studio neutre
bpy.ops.mesh.primitive_plane_add(size=18, location=(0, 0, 0))
floor = bpy.context.active_object
floor.name = "Studio_Floor"
mat_floor = bpy.data.materials.new(name="Floor_Mat")
mat_floor.use_nodes = True
mat_floor.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.06, 0.08, 0.12, 1)
mat_floor.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.35
floor.data.materials.append(mat_floor)

# Objet héros (à remplacer par votre asset .GLB importé)
bpy.ops.mesh.primitive_uv_sphere_add(radius=1.0, location=(0, 0, 1.05))
hero = bpy.context.active_object
hero.name = "Hero_Object"
bpy.ops.object.shade_smooth()
mat_hero = bpy.data.materials.new(name="Hero_Mat")
mat_hero.use_nodes = True
mat_hero.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.08, 0.56, 0.92, 1)
mat_hero.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.45
mat_hero.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.22
hero.data.materials.append(mat_hero)

# Éclairage 3 points studio
def add_area_light(name, loc, energy, size=3.5):
    bpy.ops.object.light_add(type='AREA', location=loc)
    l = bpy.context.active_object
    l.name = name
    l.data.energy = energy
    l.data.size = size
    return l

add_area_light("Key_Light", (4.5, -4.0, 5.5), 420)
add_area_light("Fill_Light", (-4.5, -2.5, 3.0), 160)
add_area_light("Rim_Light", (0.0, 4.5, 4.0), 280)

# Caméra orbitale douce
bpy.ops.object.camera_add(location=(0, -6.0, 2.2))
cam = bpy.context.active_object
cam.rotation_euler = (math.radians(74), 0, 0)
scene.camera = cam

# Export automatique GLB prêt pour le web / Studio
bpy.ops.export_scene.gltf(filepath="geniis_scene.glb", export_format='GLB')
print("Scène Blender générée : geniis_scene.glb")
`;
}

function buildPremiereFcpxml(prompt: string, title: string, durationSec: number): string {
  const safeTitle = escapeXml(title || 'Montage Geniis');
  const safePrompt = escapeXml(prompt || 'Séquence préparée par votre agent monteur vidéo IA.');
  const totalSec = Math.max(5, Math.min(600, Math.round(durationSec || 30)));
  const frames = totalSec * 25;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="r1" name="FFVideoFormat1080p25" frameDuration="1/25s" width="1920" height="1080"/>
  </resources>
  <library>
    <event name="${safeTitle}">
      <project name="${safeTitle} — Timeline">
        <sequence format="r1" duration="${frames}/25s" tcStart="0s" tcFormat="NDF">
          <spine>
            <gap name="01_Intro_Accroche" offset="0s" duration="5s">
              <marker start="0s" duration="1/25s" value="ACCROCHE — Placer rush principal ou plan IA"/>
            </gap>
            <gap name="02_Corps_Montage" offset="5s" duration="${Math.max(1, totalSec - 10)}s">
              <marker start="5s" duration="1/25s" value="${safePrompt.slice(0, 120)}"/>
            </gap>
            <gap name="03_Outro_CTA" offset="${Math.max(5, totalSec - 5)}s" duration="5s">
              <marker start="${Math.max(5, totalSec - 5)}s" duration="1/25s" value="OUTRO — Logo, musique &amp; appel à l'action"/>
            </gap>
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
}

async function fetchBinaryFromRemoteMediaUrl(url: string, maxBytes: number): Promise<{
  buffer: Buffer;
  contentType: string;
}> {
  const safeUrl = assertSafeExternalHttpsUrl(url, 'URL de sortie fournisseur');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const resp = await fetch(safeUrl, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`Téléchargement du média impossible (HTTP ${resp.status}).`);
    }
    const contentLength = Number(resp.headers.get('content-length') || 0);
    if (contentLength > maxBytes) {
      throw new Error(`Fichier généré trop volumineux (${Math.round(contentLength / 1024 / 1024)} Mo).`);
    }
    const ab = await resp.arrayBuffer();
    if (ab.byteLength > maxBytes || ab.byteLength === 0) {
      throw new Error('Taille de média généré invalide.');
    }
    return {
      buffer: Buffer.from(ab),
      contentType: (resp.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim(),
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractFalOutputUrl(payload: any): string | null {
  if (!payload || typeof payload !== 'object') return null;
  if (typeof payload.images?.[0]?.url === 'string') return payload.images[0].url;
  if (typeof payload.image?.url === 'string') return payload.image.url;
  if (typeof payload.video?.url === 'string') return payload.video.url;
  if (typeof payload.audio?.url === 'string') return payload.audio.url;
  if (typeof payload.audio_file?.url === 'string') return payload.audio_file.url;
  if (typeof payload.model_mesh?.url === 'string') return payload.model_mesh.url;
  if (typeof payload.mesh?.url === 'string') return payload.mesh.url;
  if (typeof payload.output?.url === 'string') return payload.output.url;
  if (typeof payload.url === 'string') return payload.url;
  return null;
}

async function runFalAiGeneration(params: {
  model: MediaAiModelSpec;
  apiKey: string;
  prompt: string;
  aspectRatio?: string;
  units: number;
  sourceImageUrl?: string;
  sourceAudioUrl?: string;
  sourceVideoUrl?: string;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const { model, apiKey, prompt, aspectRatio, units, sourceImageUrl, sourceAudioUrl, sourceVideoUrl } =
    params;

  const body: Record<string, unknown> = { prompt };
  if (model.domain === 'image') {
    if (aspectRatio) body.aspect_ratio = aspectRatio;
    if (model.endpointId.includes('flux/schnell')) {
      body.num_images = Math.min(4, Math.max(1, units));
      body.enable_safety_checker = true;
    } else if (model.endpointId.includes('flux-pro')) {
      body.image_size = aspectRatio === '9:16' ? 'portrait_16_9' : aspectRatio === '1:1' ? 'square_hd' : 'landscape_16_9';
      body.safety_tolerance = '2';
    }
  } else if (model.domain === 'video') {
    if (aspectRatio) body.aspect_ratio = aspectRatio;
    body.duration = String(Math.max(model.minUnits, Math.min(model.maxUnits, units)));
  } else if (model.domain === 'avatar_lipsync') {
    if (sourceImageUrl) body.image_url = assertSafeExternalHttpsUrl(sourceImageUrl, 'Photo source');
    if (sourceAudioUrl) body.audio_url = assertSafeExternalHttpsUrl(sourceAudioUrl, 'Audio source');
    if (sourceVideoUrl) body.video_url = assertSafeExternalHttpsUrl(sourceVideoUrl, 'Vidéo source');
  } else if (model.domain === 'model_3d') {
    if (sourceImageUrl) body.image_url = assertSafeExternalHttpsUrl(sourceImageUrl, 'Image 3D source');
  } else if (model.domain === 'music') {
    body.lyrics = prompt;
    body.tags = 'professional studio mix, high fidelity';
  } else if (model.domain === 'voice_edit') {
    if (sourceAudioUrl) body.audio_url = assertSafeExternalHttpsUrl(sourceAudioUrl, 'Audio à transcrire');
    body.task = 'transcribe';
    body.chunk_level = 'segment';
  }

  const submitUrl = `https://fal.run/${model.endpointId}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  try {
    const resp = await fetch(submitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await resp.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    if (!resp.ok) {
      const msg = json?.detail || json?.error || json?.message || text.slice(0, 180);
      throw new Error(`fal.ai (${resp.status}) : ${msg}`);
    }

    if (model.endpointId.includes('whisper') && (json?.chunks || json?.text)) {
      const chunks = Array.isArray(json.chunks) ? json.chunks : [];
      const srtLines = chunks.length
        ? chunks.map((c: any, idx: number) => {
            const start = formatSrtTime(Number(c.timestamp?.[0] || idx * 3));
            const end = formatSrtTime(Number(c.timestamp?.[1] || idx * 3 + 3));
            return `${idx + 1}\n${start} --> ${end}\n${String(c.text || '').trim()}\n`;
          })
        : [`1\n00:00:00,000 --> 00:00:05,000\n${String(json.text || '').trim()}\n`];
      return {
        buffer: Buffer.from(srtLines.join('\n'), 'utf8'),
        mimeType: 'application/x-subrip',
      };
    }

    const remoteUrl = extractFalOutputUrl(json);
    if (!remoteUrl) {
      throw new Error('Réponse fal.ai sans fichier média exploitable.');
    }
    const maxBytes = model.domain === 'video' || model.domain === 'avatar_lipsync' ? 80 * 1024 * 1024 : 30 * 1024 * 1024;
    const downloaded = await fetchBinaryFromRemoteMediaUrl(remoteUrl, maxBytes);
    return {
      buffer: downloaded.buffer,
      mimeType: downloaded.contentType || model.outputMimeType,
    };
  } finally {
    clearTimeout(timer);
  }
}

function formatSrtTime(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const p = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`;
}

async function runGeminiImageGeneration(params: {
  model: MediaAiModelSpec;
  apiKey: string;
  prompt: string;
  aspectRatio?: string;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const ratio =
    params.aspectRatio === '9:16' || params.aspectRatio === '1:1' || params.aspectRatio === '4:3' || params.aspectRatio === '3:4'
      ? params.aspectRatio
      : '16:9';
  const resp = await ai.models.generateContent({
    model: params.model.endpointId,
    contents: `${params.prompt.trim()}\n\nUltra-clean studio quality, coherent anatomy, sharp details, zero unwanted artifacts or gibberish text.`,
    config: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: ratio },
    },
  });
  const imgPart = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!imgPart?.inlineData?.data) {
    throw new Error('Le modèle Gemini Image HD n’a renvoyé aucune image.');
  }
  return {
    buffer: Buffer.from(imgPart.inlineData.data, 'base64'),
    mimeType: imgPart.inlineData.mimeType || 'image/png',
  };
}

export interface ExecuteMediaJobInput {
  organizationId: string;
  agentId?: string | null;
  agentName?: string | null;
  modelId: string;
  prompt: string;
  title?: string;
  aspectRatio?: string;
  units?: number;
  sourceImageUrl?: string;
  sourceAudioUrl?: string;
  sourceVideoUrl?: string;
  consentConfirmed?: boolean;
}

export async function executeMediaGenerationJob(
  input: ExecuteMediaJobInput,
): Promise<MediaGenerationJobRecord> {
  const orgId = String(input.organizationId || '').trim();
  const prompt = String(input.prompt || '').trim();
  if (!orgId || !prompt || prompt.length < 4) {
    throw new Error('Organisation et description (prompt) requises.');
  }

  const models = await listEffectiveMediaModels(false);
  const model = models.find((m) => m.id === input.modelId);
  if (!model) {
    throw new Error('Modèle média introuvable ou désactivé par l’administrateur.');
  }

  if (model.requiresConsent && !input.consentConfirmed) {
    throw new Error(
      'Confirmation de consentement obligatoire : certifiez disposer des droits sur le visage et/ou la voix utilisés.',
    );
  }
  if (model.requiresSourceImage && !input.sourceImageUrl?.trim()) {
    throw new Error('Une image source HTTPS est requise pour ce modèle.');
  }
  if (model.requiresSourceVideo && !input.sourceVideoUrl?.trim()) {
    throw new Error('Une vidéo source HTTPS est requise pour ce modèle.');
  }
  if (model.requiresSourceAudio && !input.sourceAudioUrl?.trim()) {
    throw new Error('Un fichier audio source HTTPS est requis pour ce modèle.');
  }

  const quote = estimateMediaJobCost(model, input.units);
  const jobId = `med-${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + DEFAULT_RETENTION_DAYS * 86400_000).toISOString();
  const baseFilename = `${slugify(input.title || prompt.slice(0, 32))}-${jobId.slice(-4)}.${model.outputFormat}`;

  // 1) Local 0-credit script generators (Blender .py & Premiere/DaVinci .xml)
  if (model.provider === 'local_script') {
    const content =
      model.outputFormat === 'py'
        ? buildBlenderPythonScript(prompt, input.title || 'Scene')
        : buildPremiereFcpxml(prompt, input.title || 'Montage', Number(input.units) || 30);
    const buffer = Buffer.from(content, 'utf8');

    let storageInfo: MediaGenerationJobRecord['storage'] = {
      provider: 'none',
      primaryDefault: 'backblaze_b2',
      secondaryFallback: 'cloudflare_r2',
      mimeType: model.outputMimeType,
      sizeBytes: buffer.byteLength,
      retentionDays: DEFAULT_RETENTION_DAYS,
      expiresAt,
    };
    let signedUrl: string | null = null;

    if (isR2Configured()) {
      const uploaded = await uploadBufferToR2({
        organizationId: orgId,
        category: 'deliverable',
        filename: baseFilename,
        mimeType: model.outputMimeType,
        buffer,
      });
      storageInfo = {
        provider: uploaded.provider,
        primaryDefault: 'backblaze_b2',
        secondaryFallback: 'cloudflare_r2',
        bucketHint: uploaded.r2Bucket,
        objectKey: uploaded.r2ObjectKey,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        retentionDays: DEFAULT_RETENTION_DAYS,
        expiresAt,
      };
      signedUrl = uploaded.signedUrl;
    }

    const record: MediaGenerationJobRecord = {
      id: jobId,
      organizationId: orgId,
      agentId: input.agentId || null,
      agentName: input.agentName || null,
      domain: model.domain,
      modelId: model.id,
      modelDisplayName: model.displayName,
      provider: model.provider,
      prompt,
      aspectRatio: input.aspectRatio || null,
      units: quote.units,
      unit: model.unit,
      status: 'completed',
      creditsCharged: 0,
      creditsRefunded: 0,
      grossClientEur: 0,
      supplierReserveEur: 0,
      netProfitEur: 0,
      outputFormat: model.outputFormat,
      outputMimeType: model.outputMimeType,
      filename: baseFilename,
      storage: storageInfo,
      signedUrl,
      errorMessage: null,
      consentConfirmed: Boolean(input.consentConfirmed),
      createdAt: now,
    };

    const existing = await listOrgMediaJobs(orgId);
    await saveOrgMediaJobs(orgId, [record, ...existing]);
    return record;
  }

  // 2) Verify provider API key is configured BEFORE debiting credits
  const { apiKey } = await readMediaProviderKey(model.provider);
  if (!apiKey) {
    throw new Error(
      `Fournisseur « ${model.provider === 'fal_ai' ? 'fal.ai' : model.provider === 'replicate' ? 'Replicate' : 'Gemini Image'} » non configuré sur le serveur. Aucun crédit n’a été débité. Ajoutez la clé dans Administration → Studio Média IA.`,
    );
  }

  // 3) Check wallet & reserve credits atomically
  const wallet = await repository.getWalletSnapshot(orgId);
  const totalAvailable = Number(wallet.monthlyIncludedCredits || 0) + Number(wallet.purchasedCredits || 0);
  if (totalAvailable < quote.creditsRequired) {
    throw new Error(
      `Crédits insuffisants : ${quote.creditsRequired} cr. requis (solde disponible : ${totalAvailable.toFixed(1)} cr.).`,
    );
  }

  await repository.meterCredits(
    orgId,
    'ai_reasoning',
    -quote.creditsRequired,
    `Studio Média IA : ${model.shortLabel} (${quote.units} ${quote.unit})`,
    `media-debit-${jobId}`,
  );

  // 4) Execute real provider call with automatic 100% credit refund on failure
  try {
    let generated: { buffer: Buffer; mimeType: string };
    if (model.provider === 'google_image') {
      generated = await runGeminiImageGeneration({
        model,
        apiKey,
        prompt,
        aspectRatio: input.aspectRatio,
      });
    } else if (model.provider === 'fal_ai') {
      generated = await runFalAiGeneration({
        model,
        apiKey,
        prompt,
        aspectRatio: input.aspectRatio,
        units: quote.units,
        sourceImageUrl: input.sourceImageUrl,
        sourceAudioUrl: input.sourceAudioUrl,
        sourceVideoUrl: input.sourceVideoUrl,
      });
    } else {
      throw new Error('Connecteur fournisseur Replicate en attente de version de modèle.');
    }

    // 5) Persist generated media strictly on Backblaze B2 (primary) or Cloudflare R2 (secondary) — NEVER Supabase
    let storageInfo: MediaGenerationJobRecord['storage'] = {
      provider: 'none',
      primaryDefault: 'backblaze_b2',
      secondaryFallback: 'cloudflare_r2',
      mimeType: generated.mimeType,
      sizeBytes: generated.buffer.byteLength,
      retentionDays: DEFAULT_RETENTION_DAYS,
      expiresAt,
    };
    let signedUrl: string | null = null;

    if (isR2Configured()) {
      const uploaded = await uploadBufferToR2({
        organizationId: orgId,
        category: 'deliverable',
        filename: baseFilename,
        mimeType: generated.mimeType,
        buffer: generated.buffer,
        maxBytes: 90 * 1024 * 1024,
      });
      storageInfo = {
        provider: uploaded.provider,
        primaryDefault: 'backblaze_b2',
        secondaryFallback: 'cloudflare_r2',
        bucketHint: uploaded.r2Bucket,
        objectKey: uploaded.r2ObjectKey,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        retentionDays: DEFAULT_RETENTION_DAYS,
        expiresAt,
      };
      signedUrl = uploaded.signedUrl;
    } else {
      throw new Error(
        'Stockage externe requis : configurez Backblaze B2 (principal) ou Cloudflare R2 (secondaire) pour enregistrer les médias sans saturer Supabase.',
      );
    }

    // 6) Record exact supplier reserve & net profit in Admin Finance Ledger (existing platform billing method!)
    await recordFinanceSplitEntry({
      organizationId: orgId,
      missionId: jobId,
      agentName: input.agentName || 'Studio Média IA',
      provider: model.provider === 'google_image' ? 'google' : 'byom',
      modelId: model.id,
      modelDisplayName: model.displayName,
      tokensInput: 0,
      tokensOutput: 0,
      creditsCharged: quote.creditsRequired,
      grossClientAmountEur: quote.clientPriceEur,
      supplierReserveEur: quote.supplierReserveEur,
    }).catch(() => undefined);

    const record: MediaGenerationJobRecord = {
      id: jobId,
      organizationId: orgId,
      agentId: input.agentId || null,
      agentName: input.agentName || null,
      domain: model.domain,
      modelId: model.id,
      modelDisplayName: model.displayName,
      provider: model.provider,
      prompt,
      aspectRatio: input.aspectRatio || null,
      units: quote.units,
      unit: model.unit,
      status: 'completed',
      creditsCharged: quote.creditsRequired,
      creditsRefunded: 0,
      grossClientEur: quote.clientPriceEur,
      supplierReserveEur: quote.supplierReserveEur,
      netProfitEur: quote.netProfitEur,
      outputFormat: model.outputFormat,
      outputMimeType: generated.mimeType,
      filename: baseFilename,
      storage: storageInfo,
      signedUrl,
      errorMessage: null,
      consentConfirmed: Boolean(input.consentConfirmed),
      createdAt: now,
    };

    const existing = await listOrgMediaJobs(orgId);
    await saveOrgMediaJobs(orgId, [record, ...existing]);
    return record;
  } catch (err: any) {
    // Full automatic credit refund if generation or storage fails
    await repository
      .meterCredits(
        orgId,
        'ai_reasoning',
        quote.creditsRequired,
        `Remboursement auto Studio Média IA (${model.shortLabel})`,
        `media-refund-${jobId}`,
      )
      .catch(() => undefined);

    throw new Error(
      `${err?.message || 'Échec génération média.'} Vos ${quote.creditsRequired} crédits ont été remboursés automatiquement.`,
    );
  }
}

export async function getFreshSignedMediaUrl(
  orgId: string,
  jobId: string,
  download = false,
): Promise<{ url: string; filename: string; provider: string }> {
  const jobs = await listOrgMediaJobs(orgId);
  const job = jobs.find((j) => j.id === jobId);
  if (!job || !job.storage.objectKey) {
    throw new Error('Média introuvable dans le stockage externe.');
  }
  const url = await createSignedReadUrlR2(
    job.storage.objectKey,
    3600,
    download ? job.filename : undefined,
    job.storage.bucketHint,
  );
  return {
    url,
    filename: job.filename,
    provider: job.storage.provider,
  };
}

export async function deleteMediaJob(orgId: string, jobId: string): Promise<void> {
  const jobs = await listOrgMediaJobs(orgId);
  const target = jobs.find((j) => j.id === jobId);
  if (target?.storage.objectKey) {
    await deleteObjectFromR2(target.storage.objectKey, target.storage.bucketHint).catch(() => undefined);
  }
  const remaining = jobs.filter((j) => j.id !== jobId);
  await saveOrgMediaJobs(orgId, remaining);
}

export async function cleanupExpiredMediaJobs(orgId: string): Promise<{ deletedCount: number }> {
  const jobs = await listOrgMediaJobs(orgId);
  const nowMs = Date.now();
  const kept: MediaGenerationJobRecord[] = [];
  let deletedCount = 0;

  for (const job of jobs) {
    const expMs = job.storage.expiresAt ? Date.parse(job.storage.expiresAt) : 0;
    if (expMs > 0 && expMs < nowMs) {
      if (job.storage.objectKey) {
        await deleteObjectFromR2(job.storage.objectKey, job.storage.bucketHint).catch(() => undefined);
      }
      deletedCount += 1;
    } else {
      kept.push(job);
    }
  }
  if (deletedCount > 0) {
    await saveOrgMediaJobs(orgId, kept);
  }
  return { deletedCount };
}
