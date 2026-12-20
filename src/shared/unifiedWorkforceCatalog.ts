// ============================================================================
// Geniis — Catalogue Unifié des Postes Individuels
// Fusionne sans doublons :
// 1. Le catalogue mondial de base (WORLD_JOB_POSITIONS)
// 2. Les postes individuels artisanaux, BTP, réparation, santé & 3D (EXPANDED_SINGLE_POSITIONS)
// 3. Tous les postes issus des 40 Types d'Entreprise (WORLD_COMPANY_CATEGORIES)
// ============================================================================

import { EXPANDED_SINGLE_POSITIONS } from './expandedWorkforceCatalog';
import { WORLD_COMPANY_CATEGORIES } from './worldCompanyTemplates';
import {
  WORLD_JOB_POSITIONS,
  type WorldJobPositionTemplate,
} from './worldWorkforceCatalog';

function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[,;/\\|.+()&'"’\-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function buildUnifiedCatalog(): WorldJobPositionTemplate[] {
  const result: WorldJobPositionTemplate[] = [];
  const seenKeys = new Set<string>();

  const registerItem = (item: WorldJobPositionTemplate) => {
    const key = normalizeText(item.title);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    result.push(item);
  };

  // 1. Priorité aux postes individuels terrain / artisanaux / studios 3D
  for (const item of EXPANDED_SINGLE_POSITIONS) {
    registerItem(item);
  }

  // 2. Tous les postes historiques du catalogue mondial
  for (const item of WORLD_JOB_POSITIONS) {
    registerItem(item);
  }

  // 3. Tous les postes qui étaient uniquement dans les 40 Types d'Entreprise
  for (const cat of WORLD_COMPANY_CATEGORIES) {
    for (const pos of cat.positions) {
      const domainLabel = cat.sectorBadge || pos.department;
      const keywords = Array.from(
        new Set([
          ...pos.title.split(/[\s,/()&-]+/).filter((w) => w.length >= 3),
          ...pos.department.split(/[\s,/()&-]+/).filter((w) => w.length >= 3),
          ...cat.name.split(/[\s,/()&-]+/).filter((w) => w.length >= 3),
        ]),
      ).slice(0, 12);

      registerItem({
        id: `pos-cat-${slugify(pos.id || pos.title)}`,
        title: pos.title,
        department: pos.department,
        hierarchyTier: ([1, 2, 3, 4, 5].includes(pos.hierarchyTier)
          ? pos.hierarchyTier
          : 2) as 1 | 2 | 3 | 4 | 5,
        requiresHumanEscalation: Boolean(pos.requiresHumanEscalation),
        requiredSoftware: pos.requiredSoftware || [],
        responsibilities: pos.responsibilities || [],
        domain: domainLabel,
        sector: cat.name,
        keywords,
      });
    }
  }

  return result;
}

export const UNIFIED_JOB_POSITIONS: WorldJobPositionTemplate[] = buildUnifiedCatalog();

const STOP_WORDS = new Set(['de', 'du', 'des', 'en', 'et', 'ou', 'le', 'la', 'les', 'un', 'une', 'au', 'aux', 'a', 'd', 'l']);

export function findUnifiedJobPositionsByQuery(
  query: string,
  departmentFilter?: string,
  preferredDepartment?: string,
): WorldJobPositionTemplate[] {
  const qNorm = normalizeText(query);
  const rawTokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const filteredTokens =
    rawTokens.length > 1
      ? rawTokens.filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
      : rawTokens;
  const tokens = filteredTokens.length > 0 ? filteredTokens : rawTokens;

  const scoped = UNIFIED_JOB_POSITIONS.filter((p) => {
    if (departmentFilter && departmentFilter !== 'ALL' && p.department !== departmentFilter) {
      return false;
    }
    return true;
  });

  if (tokens.length === 0) return scoped;

  const scored: Array<{ item: WorldJobPositionTemplate; matchCount: number; score: number }> = [];

  for (const p of scoped) {
    const titleNorm = normalizeText(p.title);
    const deptNorm = normalizeText(p.department);
    const metaNorm = normalizeText(`${p.domain} ${p.sector} ${p.keywords.join(' ')}`);
    const respNorm = normalizeText(p.responsibilities.join(' '));
    const fullHaystack = `${titleNorm} ${deptNorm} ${metaNorm} ${respNorm}`;

    let matchCount = 0;
    let score = 0;

    for (const tok of tokens) {
      const inTitle = titleNorm.includes(tok);
      const inMeta = metaNorm.includes(tok) || deptNorm.includes(tok);
      const inResp = respNorm.includes(tok);
      if (inTitle || inMeta || inResp) {
        matchCount += 1;
        if (titleNorm === tok) score += 100;
        else if (titleNorm.startsWith(tok)) score += 60;
        else if (inTitle) score += 40;
        else if (inMeta) score += 20;
        else score += 8;
      } else if (fullHaystack.includes(tok)) {
        matchCount += 1;
        score += 5;
      }
    }

    if (matchCount === 0) continue;
    if (qNorm && titleNorm.includes(qNorm)) score += 80;
    if (preferredDepartment && p.department === preferredDepartment) score += 6;
    scored.push({ item: p, matchCount, score });
  }

  const allMatches = scored.filter((s) => s.matchCount === tokens.length);
  const pool =
    allMatches.length >= 2 || tokens.length === 1
      ? allMatches
      : scored;

  pool.sort((a, b) => {
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    return b.score - a.score;
  });

  return pool.map((s) => s.item);
}
