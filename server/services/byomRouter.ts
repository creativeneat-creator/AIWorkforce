import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  ByomProvider,
  ByomProviderConfig,
  FreePoolProviderId,
  PlanTier,
  PlanTierSpec,
} from '../../src/shared/types.ts';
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
    monthlyIncludedCredits: 0,
    maxOrganizations: 1,
    byomAllowed: false,
    digitalTwinAllowed: false,
    highlights: [
      'Jusqu’à 15 agents spécialisés actifs',
      'Accès IA selon disponibilité serveur (capacité partagée & limites journalières)',
      'Option Pass Journée 24h ou crédits pour modèle précis',
    ],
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

export interface DirectProviderCompletionResult {
  text: string;
  tokensInput: number;
  tokensOutput: number;
}

export async function callDirectProviderCompletionWithUsage(input: {
  provider: ByomProvider | 'google' | FreePoolProviderId;
  modelName: string;
  apiKey: string;
  prompt: string;
  systemInstruction?: string;
  endpointUrl?: string | null;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<DirectProviderCompletionResult> {
  const maxTokens = Math.max(128, Math.min(8192, input.maxTokens || 2400));

  if (input.provider === 'google' || input.provider === 'google_free') {
    const ai = new GoogleGenAI({
      apiKey: input.apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: input.modelName || 'gemini-3.5-flash-lite',
      contents: input.prompt,
      config: {
        ...(input.systemInstruction ? { systemInstruction: input.systemInstruction } : {}),
        ...(input.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    });
    const usage = (response as any)?.usageMetadata;
    const text = (response.text || '').trim();
    return {
      text,
      tokensInput: Number(usage?.promptTokenCount) || Math.ceil(input.prompt.length / 4),
      tokensOutput: Number(usage?.candidatesTokenCount) || Math.ceil(text.length / 4),
    };
  }

  if (input.provider === 'anthropic') {
    const endpoint = input.endpointUrl || 'https://api.anthropic.com/v1/messages';
    assertSafeExternalHttpsUrl(endpoint);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': input.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: input.modelName,
        max_tokens: maxTokens,
        ...(input.systemInstruction ? { system: input.systemInstruction } : {}),
        messages: [{ role: 'user', content: input.prompt }],
      }),
      signal: AbortSignal.timeout(25000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || `Anthropic HTTP ${res.status}`);
    const text = json?.content?.[0]?.text || '';
    return {
      text,
      tokensInput: Number(json?.usage?.input_tokens) || Math.ceil(input.prompt.length / 4),
      tokensOutput: Number(json?.usage?.output_tokens) || Math.ceil(text.length / 4),
    };
  }

  if (input.provider === 'cohere' || input.provider === 'cohere_trial') {
    const endpoint = input.endpointUrl || 'https://api.cohere.com/v2/chat';
    assertSafeExternalHttpsUrl(endpoint);
    const messages: { role: string; content: string }[] = [];
    if (input.systemInstruction) {
      messages.push({ role: 'system', content: input.systemInstruction });
    }
    messages.push({ role: 'user', content: input.prompt });
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify({
        model: input.modelName,
        messages,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(25000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.message || json?.error?.message || `Cohere HTTP ${res.status}`);
    const text = json?.message?.content?.[0]?.text || '';
    return {
      text,
      tokensInput: Number(json?.usage?.tokens?.input_tokens) || Math.ceil(input.prompt.length / 4),
      tokensOutput: Number(json?.usage?.tokens?.output_tokens) || Math.ceil(text.length / 4),
    };
  }

  // OpenAI-compatible 1st-party & Free Pool endpoints
  const defaultBase =
    input.provider === 'deepseek'
      ? 'https://api.deepseek.com/v1/chat/completions'
      : input.provider === 'mistral'
        ? 'https://api.mistral.ai/v1/chat/completions'
        : input.provider === 'qwen'
          ? 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions'
          : input.provider === 'openai'
            ? 'https://api.openai.com/v1/chat/completions'
            : input.provider === 'groq'
              ? 'https://api.groq.com/openai/v1/chat/completions'
              : input.provider === 'openrouter_free'
                ? 'https://openrouter.ai/api/v1/chat/completions'
                : input.provider === 'nvidia_nim'
                  ? 'https://integrate.api.nvidia.com/v1/chat/completions'
                  : input.provider === 'github_models'
                    ? 'https://models.inference.ai.azure.com/chat/completions'
                    : input.provider === 'cerebras_trial'
                      ? 'https://api.cerebras.ai/v1/chat/completions'
                      : `${(input.endpointUrl || '').replace(/\/$/, '')}/v1/chat/completions`;

  const endpoint =
    input.provider === 'ollama_compatible'
      ? defaultBase
      : input.endpointUrl
        ? input.endpointUrl
        : defaultBase;

  assertSafeExternalHttpsUrl(endpoint);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (input.apiKey) headers.Authorization = `Bearer ${input.apiKey}`;
  if (input.provider === 'openrouter_free') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://geniis.ai';
    headers['X-Title'] = 'Geniis AI Platform';
  }

  const messages: { role: string; content: string }[] = [];
  if (input.systemInstruction) {
    messages.push({ role: 'system', content: input.systemInstruction });
  }
  messages.push({ role: 'user', content: input.prompt });

  const bodyPayload: Record<string, unknown> = {
    model: input.modelName,
    messages,
    max_tokens: maxTokens,
  };
  if (
    input.jsonMode &&
    input.provider !== 'deepseek' &&
    input.modelName !== 'deepseek-reasoner' &&
    input.provider !== 'openrouter_free' &&
    input.provider !== 'nvidia_nim'
  ) {
    bodyPayload.response_format = { type: 'json_object' };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(30000),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || json?.message || `Provider HTTP ${res.status}`);
  const text = json?.choices?.[0]?.message?.content || '';
  return {
    text,
    tokensInput: Number(json?.usage?.prompt_tokens) || Math.ceil(input.prompt.length / 4),
    tokensOutput: Number(json?.usage?.completion_tokens) || Math.ceil(text.length / 4),
  };
}

export async function callExternalByomCompletion(
  cfg: ByomProviderConfig,
  apiKey: string,
  prompt: string,
): Promise<string> {
  const result = await callDirectProviderCompletionWithUsage({
    provider: cfg.provider,
    modelName: cfg.modelName,
    apiKey,
    prompt,
    endpointUrl: cfg.endpointUrl,
    maxTokens: 512,
  });
  return result.text;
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
