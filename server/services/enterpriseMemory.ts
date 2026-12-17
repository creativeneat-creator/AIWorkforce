import crypto from 'node:crypto';
import type { EnterpriseMemoryEntry } from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { buildMemoryGraphContextDigest } from './memoryGraphEngine.ts';

const memoryStore = new Map<string, EnterpriseMemoryEntry[]>();

function normalizeWords(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
}

/**
 * Enregistre de façon persistante un ordre patronal, une conclusion de réunion ou un résultat de tâche.
 * Si allowedAgentIds est vide, la mémoire est partagée à toute l'entreprise.
 * Sinon (ex: compte rendu de réunion restreint aux participants + absents autorisés), seuls ces agents y ont accès.
 */
export async function recordEnterpriseMemoryEntry(input: {
  organizationId: string;
  sourceType: EnterpriseMemoryEntry['sourceType'];
  sourceId?: string | null;
  title: string;
  content: string;
  tags?: string[];
  allowedAgentIds?: string[];
  createdBy?: string;
}): Promise<EnterpriseMemoryEntry> {
  const entry: EnterpriseMemoryEntry = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    sourceType: input.sourceType,
    sourceId: input.sourceId || null,
    title: input.title.trim().slice(0, 180),
    content: input.content.trim().slice(0, 4000),
    tags: Array.from(new Set((input.tags || []).map((t) => t.trim()).filter(Boolean))).slice(0, 16),
    allowedAgentIds: Array.from(new Set((input.allowedAgentIds || []).filter(Boolean))),
    createdBy: input.createdBy || 'Direction',
    createdAt: new Date().toISOString(),
  };

  const list = memoryStore.get(input.organizationId) || [];
  list.unshift(entry);
  memoryStore.set(input.organizationId, list.slice(0, 200));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('shared_workforce_resources').insert({
        id: entry.id,
        source_organization_id: input.organizationId,
        creator_attribution: entry.createdBy || 'Direction',
        resource_type: 'procedure',
        title: entry.title,
        domain: `memory:${entry.sourceType}`,
        description: entry.content.slice(0, 400),
        payload: {
          kind: 'enterprise_memory',
          entry,
        },
        version: 1,
        license_type: 'organization_share',
        moderation_status: 'approved',
        moderation_notes: entry.allowedAgentIds.length > 0 ? 'restricted_agents' : 'org_wide',
      });
      if (error && !isMissingSchemaTableError(error)) {
        // Fallback already stored in memoryStore
      }
    } catch {
      // Non-blocking fallback
    }
  }

  return entry;
}

export async function listEnterpriseMemoryEntries(
  organizationId: string,
  options?: { agentId?: string; limit?: number },
): Promise<EnterpriseMemoryEntry[]> {
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') return [];
  const limit = options?.limit || 40;
  const local = memoryStore.get(organizationId) || [];
  const byId = new Map<string, EnterpriseMemoryEntry>(local.map((e) => [e.id, e]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('shared_workforce_resources')
        .select('id, payload, created_at')
        .eq('source_organization_id', organizationId)
        .eq('resource_type', 'procedure')
        .like('domain', 'memory:%')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const entry = (row.payload as any)?.entry as EnterpriseMemoryEntry | undefined;
          if (entry && entry.id && !byId.has(entry.id)) {
            byId.set(entry.id, entry);
          }
        }
      }
    } catch {
      // Use in-memory store
    }
  }

  let items = Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );

  if (options?.agentId) {
    items = items.filter(
      (item) =>
        item.allowedAgentIds.length === 0 || item.allowedAgentIds.includes(options.agentId!),
    );
  }

  return items.slice(0, limit);
}

/**
 * Met à jour la liste des agents autorisés à lire un compte rendu de réunion ou une mémoire existante
 * (utile pour partager un compte rendu avec un agent absent après la réunion).
 */
export async function updateMemoryAllowedAgents(
  organizationId: string,
  sourceId: string,
  allowedAgentIds: string[],
): Promise<void> {
  const uniqueIds = Array.from(new Set(allowedAgentIds.filter(Boolean)));
  const local = memoryStore.get(organizationId) || [];
  for (const item of local) {
    if (item.sourceId === sourceId || item.id === sourceId) {
      item.allowedAgentIds = uniqueIds;
    }
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data } = await admin
        .from('shared_workforce_resources')
        .select('id, payload')
        .eq('source_organization_id', organizationId)
        .like('domain', 'memory:%')
        .limit(50);
      for (const row of data || []) {
        const entry = (row.payload as any)?.entry as EnterpriseMemoryEntry | undefined;
        if (entry && (entry.sourceId === sourceId || entry.id === sourceId)) {
          entry.allowedAgentIds = uniqueIds;
          await admin
            .from('shared_workforce_resources')
            .update({ payload: { kind: 'enterprise_memory', entry } })
            .eq('id', row.id);
        }
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Construit un digest compact et pertinent de la mémoire active de l'agent :
 * - Décisions et comptes rendus de réunions accessibles à cet agent (y compris si absent mais autorisé)
 * - Ordres récents du patron liés au sujet en cours
 * - Livrables validés dans agent_desk_tasks, missions et storage_assets
 */
export async function getAgentContextualMemoryDigest(
  organizationId?: string,
  agentId?: string,
  queryHint?: string,
): Promise<string> {
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') return '';
  const lines: string[] = [];

  try {
    const allEntries = await listEnterpriseMemoryEntries(organizationId, {
      agentId: agentId || undefined,
      limit: 30,
    });

    const queryWords = normalizeWords(queryHint || '');
    const scored = allEntries
      .map((entry) => {
        const hay = normalizeWords(`${entry.title} ${entry.content} ${entry.tags.join(' ')}`);
        const overlap = queryWords.filter((w) => hay.includes(w)).length;
        const typePriority =
          entry.sourceType === 'meeting_minutes'
            ? 3
            : entry.sourceType === 'boss_order'
              ? 2
              : 1;
        return { entry, score: overlap * 4 + typePriority };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    if (scored.length > 0) {
      lines.push(
        'MÉMOIRE ACTIVE (Ordres du patron & Décisions de réunions applicables) :',
        ...scored.map(({ entry }) => {
          const tag =
            entry.sourceType === 'meeting_minutes'
              ? 'RÉUNION'
              : entry.sourceType === 'boss_order'
                ? 'ORDRE DIRECTION'
                : 'RÉSULTAT';
          return `- [${tag}] ${entry.title} : ${entry.content.replace(/\s+/g, ' ').slice(0, 260)}`;
        }),
      );
    }

    const admin = getSupabaseAdmin();
    if (admin) {
      const [missionsRes, deskRes, assetsRes] = await Promise.all([
        admin
          .from('missions')
          .select('title, result_summary, status, created_at')
          .eq('organization_id', organizationId)
          .in('status', ['completed', 'awaiting_approval', 'running'])
          .order('created_at', { ascending: false })
          .limit(4),
        admin
          .from('agent_desk_tasks')
          .select('title, deliverable, status, updated_at')
          .eq('organization_id', organizationId)
          .in('status', ['completed', 'awaiting_approval', 'in_progress', 'paused_for_meeting'])
          .order('updated_at', { ascending: false })
          .limit(5),
        admin
          .from('storage_assets')
          .select('filename, category, created_at')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      if (Array.isArray(missionsRes.data) && missionsRes.data.length > 0) {
        lines.push(
          'Missions récentes de l’organisation :',
          ...missionsRes.data.map(
            (m: any) =>
              `- [${m.status}] ${String(m.title || '').slice(0, 70)} : ${String(m.result_summary || '').replace(/\s+/g, ' ').slice(0, 140)}`,
          ),
        );
      }

      if (Array.isArray(deskRes.data) && deskRes.data.length > 0) {
        lines.push(
          'Tâches récentes du Bureau IA :',
          ...deskRes.data.map(
            (t: any) =>
              `- [${t.status}] ${String(t.title || '').slice(0, 70)}${t.deliverable ? ` → ${String(t.deliverable).replace(/\s+/g, ' ').slice(0, 120)}` : ''}`,
          ),
        );
      }

      if (Array.isArray(assetsRes.data) && assetsRes.data.length > 0) {
        lines.push(
          `Documents archivés (${assetsRes.data.length}) : ${assetsRes.data
            .map((a: any) => `${a.filename} (${a.category})`)
            .join(', ')}`,
        );
      }
    }

    const graphDigest = await buildMemoryGraphContextDigest(organizationId, queryHint).catch(() => '');
    if (graphDigest) {
      lines.push(graphDigest);
    }
  } catch {
    return lines.join('\n').slice(0, 2600);
  }

  return lines.join('\n').slice(0, 2800);
}

/** Compatibilité ascendante avec les appels existants dans unifiedAiBrain.ts */
export async function fetchOrganizationMemoryDigest(organizationId?: string): Promise<string> {
  return getAgentContextualMemoryDigest(organizationId);
}
