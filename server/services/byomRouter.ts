import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { ByomProvider, ByomProviderConfig, PlanTier, PlanTierSpec } from '../../src/shared/types.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';
import { assertSafeExternalHttpsUrl } from './cmsAndRuntime.ts';

export const PLAN_CATALOG: PlanTierSpec[] = [
  {
    id: 'free',
    name: 'Découverte',
    monthlyPriceEur: 0,
    monthlyPriceXof: 0,
    maxAgents: 15,
    monthlyIncludedCredits: 50,
    maxOrganizations: 1,
    byomAllowed: false,
    digitalTwinAllowed: false,
    highlights: ['Jusqu’à 15 agents spécialisés actifs', '50 crédits mensuels inclus', 'Répétiteur scolaire, Entreprises & Studio de base'],
  },
  {
    id: 'starter',
    name: 'Starter',
    monthlyPriceEur: 19,
    monthlyPriceXof: 12500,
    maxAgents: 35,
    monthlyIncludedCredits: 150,
    maxOrganizations: 2,
    byomAllowed: true,
    digitalTwinAllowed: false,
    highlights: ['Jusqu’à 35 agents spécialisés actifs', '150 crédits mensuels + modèles IA externes', 'Coffre documentaire chiffré & Exports PDF/DOCX/XLSX'],
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPriceEur: 49,
    monthlyPriceXof: 32000,
    maxAgents: 80,
    monthlyIncludedCredits: 500,
    maxOrganizations: 5,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: ['80 agents multi-métiers', 'Audit visibilité web complet & Atelier technique', 'Jumeau Numérique & Connecteurs de sites web'],
  },
  {
    id: 'business',
    name: 'Business',
    monthlyPriceEur: 119,
    monthlyPriceXof: 78000,
    maxAgents: 200,
    monthlyIncludedCredits: 1500,
    maxOrganizations: 15,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: ['200 agents & générateur d’organigramme complet', 'Appareils compagnons illimités', 'Support prioritaire & Multi-équipes'],
  },
  {
    id: 'business_plus',
    name: 'Business+',
    monthlyPriceEur: 249,
    monthlyPriceXof: 163000,
    maxAgents: 500,
    monthlyIncludedCredits: 3500,
    maxOrganizations: 40,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: ['500 agents & gouvernance par rôles avancée', 'Réseau partagé privé + modération', 'Facturation multi-devises & engagement de service'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPriceEur: 590,
    monthlyPriceXof: 387000,
    maxAgents: 2000,
    monthlyIncludedCredits: 12000,
    maxOrganizations: 200,
    byomAllowed: true,
    digitalTwinAllowed: true,
    highlights: ['2000 agents & déploiement sur mesure', 'Connecteurs IA externes illimités', 'Accompagnement sécurité & conformité'],
  },
];

export function getPlanSpec(tier: PlanTier): PlanTierSpec {
  return PLAN_CATALOG.find((p) => p.id === tier) || PLAN_CATALOG[0];
}

const previewByomConfigs: ByomProviderConfig[] = [];

export async function listByomConfigs(organizationId: string): Promise<ByomProviderConfig[]> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return previewByomConfigs.filter((c) => c.organizationId === organizationId);
  }
  const { data } = await admin
    .from('byom_provider_configs')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });

  return (data || []).map((r) => ({
    id: r.id,
    organizationId: r.organization_id,
    provider: r.provider,
    label: r.label,
    modelName: r.model_name,
    endpointUrl: r.endpoint_url,
    keyMasked: r.key_masked,
    isDefault: Boolean(r.is_default),
    status: r.status,
    lastTestedAt: r.last_tested_at,
    createdAt: r.created_at,
  }));
}

export async function saveByomConfig(input: {
  organizationId: string;
  provider: ByomProvider;
  label: string;
  modelName: string;
  endpointUrl?: string;
  apiKey?: string;
  isDefault?: boolean;
}): Promise<ByomProviderConfig> {
  if (input.endpointUrl) {
    assertSafeExternalHttpsUrl(input.endpointUrl);
  }
  const id = crypto.randomUUID();
  const keyMasked = input.apiKey?.trim()
    ? await storeVaultSecret({
        organizationId: input.organizationId,
        kind: 'byom_api_key',
        targetId: id,
        plaintext: input.apiKey.trim(),
      })
    : null;

  const admin = getSupabaseAdmin();
  if (!admin) {
    if (input.isDefault) {
      previewByomConfigs
        .filter((c) => c.organizationId === input.organizationId)
        .forEach((c) => {
          c.isDefault = false;
        });
    }
    const cfg: ByomProviderConfig = {
      id,
      organizationId: input.organizationId,
      provider: input.provider,
      label: input.label,
      modelName: input.modelName,
      endpointUrl: input.endpointUrl || null,
      keyMasked,
      isDefault: Boolean(input.isDefault),
      status: 'configured',
      createdAt: new Date().toISOString(),
    };
    previewByomConfigs.unshift(cfg);
    return cfg;
  }

  if (input.isDefault) {
    await admin
      .from('byom_provider_configs')
      .update({ is_default: false })
      .eq('organization_id', input.organizationId);
  }

  const { data, error } = await admin
    .from('byom_provider_configs')
    .insert({
      id,
      organization_id: input.organizationId,
      provider: input.provider,
      label: input.label,
      model_name: input.modelName,
      endpoint_url: input.endpointUrl || null,
      key_masked: keyMasked,
      is_default: Boolean(input.isDefault),
      status: 'configured',
    })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message || 'Erreur lors de l’enregistrement du fournisseur.');

  return {
    id: data.id,
    organizationId: data.organization_id,
    provider: data.provider,
    label: data.label,
    modelName: data.model_name,
    endpointUrl: data.endpoint_url,
    keyMasked: data.key_masked,
    isDefault: Boolean(data.is_default),
    status: data.status,
    lastTestedAt: data.last_tested_at,
    createdAt: data.created_at,
  };
}

export async function testByomConfig(organizationId: string, configId: string): Promise<{
  ok: boolean;
  outputPreview?: string;
  error?: string;
}> {
  const configs = await listByomConfigs(organizationId);
  const cfg = configs.find((c) => c.id === configId);
  if (!cfg) throw new Error('Configuration du moteur externe introuvable.');

  const apiKey = await readVaultSecret({
    organizationId,
    kind: 'byom_api_key',
    targetId: configId,
  });

  if (!apiKey && cfg.provider !== 'ollama_compatible') {
    return { ok: false, error: 'Clé API externe absente du coffre sécurisé.' };
  }

  try {
    const reply = await callExternalByomCompletion(cfg, apiKey || '', 'Réponds uniquement par: OK');
    const admin = getSupabaseAdmin();
    const now = new Date().toISOString();
    if (admin) {
      await admin
        .from('byom_provider_configs')
        .update({ status: 'verified', last_tested_at: now })
        .eq('id', configId);
    } else {
      cfg.status = 'verified';
      cfg.lastTestedAt = now;
    }
    return { ok: true, outputPreview: reply.slice(0, 120) };
  } catch (err: any) {
    const admin = getSupabaseAdmin();
    if (admin) {
      await admin.from('byom_provider_configs').update({ status: 'error' }).eq('id', configId);
    } else {
      cfg.status = 'error';
    }
    return { ok: false, error: err?.message || 'Échec du test de connexion externe.' };
  }
}

export async function callExternalByomCompletion(
  cfg: ByomProviderConfig,
  apiKey: string,
  prompt: string,
): Promise<string> {
  if (cfg.provider === 'anthropic') {
    const endpoint = cfg.endpointUrl || 'https://api.anthropic.com/v1/messages';
    assertSafeExternalHttpsUrl(endpoint);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.modelName,
        max_tokens: 512,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(15000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || `Anthropic HTTP ${res.status}`);
    return json?.content?.[0]?.text || '';
  }

  // OpenAI / Mistral / Ollama-compatible Chat Completions
  const defaultBase =
    cfg.provider === 'mistral'
      ? 'https://api.mistral.ai/v1/chat/completions'
      : cfg.provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : `${(cfg.endpointUrl || '').replace(/\/$/, '')}/v1/chat/completions`;

  const endpoint =
    cfg.provider === 'ollama_compatible'
      ? defaultBase
      : cfg.endpointUrl
        ? cfg.endpointUrl
        : defaultBase;

  assertSafeExternalHttpsUrl(endpoint);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.modelName,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 512,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `Provider HTTP ${res.status}`);
  return json?.choices?.[0]?.message?.content || '';
}

// Gemini Native TTS (gemini-3.8-flash-lite-tts via v1beta returning real audio/wav)
export async function generateSpeechWavWithGemini(input: {
  text: string;
  voiceName?: string;
}): Promise<{ wavBuffer: Buffer; mimeType: string }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur vocal est momentanément indisponible.');
  }
  const ttsAi = new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: 'v1beta',
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: input.text.slice(0, 3500),
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: input.voiceName || 'Kore',
          },
        },
      },
    },
  });

  const part = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!part?.data) {
    throw new Error('Aucun flux audio retourné par le modèle vocal.');
  }

  return {
    wavBuffer: Buffer.from(part.data, 'base64'),
    mimeType: part.mimeType || 'audio/wav',
  };
}

// Gemini Native Audio Transcription (gemini-3.5-transcribe)
export async function transcribeAudioWithGemini(input: {
  base64Audio: string;
  mimeType: string;
}): Promise<string> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur de transcription audio est momentanément indisponible.');
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: [
      {
        inlineData: {
          mimeType: input.mimeType,
          data: input.base64Audio,
        },
      },
    ],
  });

  return (response.text || '').trim();
}
