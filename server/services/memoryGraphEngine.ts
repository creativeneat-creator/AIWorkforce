import crypto from 'node:crypto';
import type {
  MemoryGraphEdge,
  MemoryGraphNode,
  MemoryGraphNodeType,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';

const memNodes = new Map<string, MemoryGraphNode[]>();
const memEdges = new Map<string, MemoryGraphEdge[]>();

function mapNodeRow(row: any): MemoryGraphNode {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    nodeType: row.node_type as MemoryGraphNodeType,
    label: String(row.label || ''),
    attributes:
      row.attributes && typeof row.attributes === 'object'
        ? (row.attributes as Record<string, string>)
        : {},
    confidence: Number(row.confidence ?? 0.9),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapEdgeRow(row: any): MemoryGraphEdge {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    sourceNodeId: String(row.source_node_id),
    targetNodeId: String(row.target_node_id),
    relation: String(row.relation || 'lie_a'),
    weight: Number(row.weight ?? 1.0),
    evidence: row.evidence ?? undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function getOrganizationMemoryGraph(organizationId: string): Promise<{
  nodes: MemoryGraphNode[];
  edges: MemoryGraphEdge[];
}> {
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') {
    return { nodes: [], edges: [] };
  }

  const localNodes = memNodes.get(organizationId) || [];
  const localEdges = memEdges.get(organizationId) || [];
  const nodeMap = new Map<string, MemoryGraphNode>(localNodes.map((n) => [n.id, n]));
  const edgeMap = new Map<string, MemoryGraphEdge>(localEdges.map((e) => [e.id, e]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const [nRes, eRes] = await Promise.all([
        admin
          .from('memory_graph_nodes')
          .select('*')
          .eq('organization_id', organizationId)
          .order('updated_at', { ascending: false })
          .limit(120),
        admin
          .from('memory_graph_edges')
          .select('*')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(200),
      ]);
      if (!nRes.error && Array.isArray(nRes.data)) {
        for (const row of nRes.data) nodeMap.set(String(row.id), mapNodeRow(row));
      }
      if (!eRes.error && Array.isArray(eRes.data)) {
        for (const row of eRes.data) edgeMap.set(String(row.id), mapEdgeRow(row));
      }
    } catch {
      // fallback to memory
    }
  }

  return {
    nodes: Array.from(nodeMap.values()).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
    edges: Array.from(edgeMap.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
  };
}

export async function upsertMemoryGraphNode(input: {
  organizationId: string;
  nodeType: MemoryGraphNodeType;
  label: string;
  attributes?: Record<string, string>;
  confidence?: number;
}): Promise<MemoryGraphNode> {
  const cleanLabel = input.label.trim().slice(0, 140);
  if (!cleanLabel) throw new Error('Libellé du nœud mémoire requis.');

  const existingGraph = await getOrganizationMemoryGraph(input.organizationId);
  const match = existingGraph.nodes.find(
    (n) => n.label.toLowerCase() === cleanLabel.toLowerCase() && n.nodeType === input.nodeType,
  );

  const nowIso = new Date().toISOString();
  const node: MemoryGraphNode = {
    id: match?.id || crypto.randomUUID(),
    organizationId: input.organizationId,
    nodeType: input.nodeType,
    label: cleanLabel,
    attributes: { ...(match?.attributes || {}), ...(input.attributes || {}) },
    confidence: input.confidence ?? match?.confidence ?? 0.92,
    updatedAt: nowIso,
  };

  const list = memNodes.get(input.organizationId) || [];
  const idx = list.findIndex((n) => n.id === node.id);
  if (idx >= 0) list[idx] = node;
  else list.unshift(node);
  memNodes.set(input.organizationId, list);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('memory_graph_nodes').upsert({
        id: node.id,
        organization_id: node.organizationId,
        node_type: node.nodeType,
        label: node.label,
        attributes: node.attributes,
        confidence: node.confidence,
        updated_at: node.updatedAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        console.warn('[MemoryGraph] Échec upsert nœud:', error.message);
      }
    } catch (err: any) {
      console.warn('[MemoryGraph] Erreur réseau upsert nœud:', err?.message || err);
    }
  }

  return node;
}

export async function createMemoryGraphRelation(input: {
  organizationId: string;
  sourceLabel: string;
  sourceType: MemoryGraphNodeType;
  relation: string;
  targetLabel: string;
  targetType: MemoryGraphNodeType;
  evidence?: string;
}): Promise<{ source: MemoryGraphNode; target: MemoryGraphNode; edge: MemoryGraphEdge }> {
  const [source, target] = await Promise.all([
    upsertMemoryGraphNode({
      organizationId: input.organizationId,
      nodeType: input.sourceType,
      label: input.sourceLabel,
    }),
    upsertMemoryGraphNode({
      organizationId: input.organizationId,
      nodeType: input.targetType,
      label: input.targetLabel,
    }),
  ]);

  const edge: MemoryGraphEdge = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    sourceNodeId: source.id,
    targetNodeId: target.id,
    relation: input.relation.trim().slice(0, 80) || 'associe_a',
    weight: 1.0,
    evidence: input.evidence?.trim().slice(0, 300),
    createdAt: new Date().toISOString(),
  };

  const list = memEdges.get(input.organizationId) || [];
  list.unshift(edge);
  memEdges.set(input.organizationId, list.slice(0, 300));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('memory_graph_edges').insert({
        id: edge.id,
        organization_id: edge.organizationId,
        source_node_id: edge.sourceNodeId,
        target_node_id: edge.targetNodeId,
        relation: edge.relation,
        weight: edge.weight,
        evidence: edge.evidence ?? null,
        created_at: edge.createdAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        console.warn('[MemoryGraph] Échec insertion relation:', error.message);
      }
    } catch (err: any) {
      console.warn('[MemoryGraph] Erreur réseau insertion relation:', err?.message || err);
    }
  }

  return { source, target, edge };
}

export async function buildMemoryGraphContextDigest(
  organizationId: string,
  queryHint?: string,
): Promise<string> {
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') return '';
  const { nodes, edges } = await getOrganizationMemoryGraph(organizationId);
  if (nodes.length === 0) return '';

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const tokens = (queryHint || '')
    .toLowerCase()
    .split(/[^a-z0-9àâéèêëîïôùûüç]+/)
    .filter((w) => w.length >= 3);

  const scoredEdges = edges
    .map((e) => {
      const s = nodeById.get(e.sourceNodeId);
      const t = nodeById.get(e.targetNodeId);
      if (!s || !t) return null;
      const line = `[${s.nodeType}] ${s.label} —(${e.relation})→ [${t.nodeType}] ${t.label}`;
      const hay = `${line} ${e.evidence || ''}`.toLowerCase();
      const score = tokens.reduce((acc, w) => acc + (hay.includes(w) ? 2 : 0), 1);
      return { line, score };
    })
    .filter((x): x is { line: string; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  if (scoredEdges.length > 0) {
    return [
      'GRAPHE DE MÉMOIRE RELATIONNELLE LONG-TERME :',
      ...scoredEdges.map((x) => `  • ${x.line}`),
    ].join('\n');
  }

  return [
    'ENTITÉS MÉMORISÉES :',
    ...nodes.slice(0, 6).map((n) => `  • [${n.nodeType}] ${n.label}`),
  ].join('\n');
}
