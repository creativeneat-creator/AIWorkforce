import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  FileUp,
  Loader2,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import type { AgentRoleProfile, SharedKnowledgePack, TocSyllabusRecord } from '../shared/types';
import {
  doesPackMatchAcademicLevel,
  extractAcademicLevelTokens,
  getRoleFamily,
} from '../shared/roleIntelligence';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface SharedRagSelectorPanelProps {
  organizationId?: string;
  agentId?: string;
  title: string;
  department: string;
  countryCode: string;
  roleProfile: AgentRoleProfile;
  onChangeRoleProfile: (next: AgentRoleProfile) => void;
}

export const SharedRagSelectorPanel: React.FC<SharedRagSelectorPanelProps> = ({
  organizationId,
  agentId,
  title,
  department,
  countryCode,
  roleProfile,
  onChangeRoleProfile,
}) => {
  const family = useMemo(() => getRoleFamily(title || 'Agent', department || ''), [title, department]);
  const [packs, setPacks] = useState<SharedKnowledgePack[]>([]);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [expandedPackId, setExpandedPackId] = useState<string | null>(null);
  const [showOtherLevels, setShowOtherLevels] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fast TOC scanner drawer
  const [showTocScanner, setShowTocScanner] = useState(false);
  const [tocTitle, setTocTitle] = useState('');
  const [tocSubject, setTocSubject] = useState('');
  const [tocRawText, setTocRawText] = useState('');
  const [tocFile, setTocFile] = useState<File | null>(null);
  const [shareToCatalog, setShareToCatalog] = useState(false);
  const [extractingToc, setExtractingToc] = useState(false);

  const selectedPackIds = roleProfile.sharedPackIds || [];
  const levelHint =
    roleProfile.specificContext?.classLevel ||
    roleProfile.specificContext?.accountingStandard ||
    roleProfile.specificContext?.projectType ||
    roleProfile.specificContext?.legalDomain ||
    '';

  const canonicalLevelKey = useMemo(() => {
    const tokens = extractAcademicLevelTokens(levelHint);
    if (tokens.length > 0) return tokens.join('+');
    return levelHint.trim().toLowerCase();
  }, [levelHint]);

  // Keep latest roleProfile/callback refs so debounced auto-loading never clobbers recent edits
  const roleProfileRef = useRef(roleProfile);
  roleProfileRef.current = roleProfile;
  const onChangeRef = useRef(onChangeRoleProfile);
  onChangeRef.current = onChangeRoleProfile;
  const lastAutoSyncKeyRef = useRef<string>('');

  // Load packs for (family, countryCode)
  useEffect(() => {
    let active = true;
    async function loadPacks() {
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          roleFamily: family,
          countryCode: countryCode || 'FR',
        });
        const res = await apiFetch<{ packs: SharedKnowledgePack[] }>(
          `/api/shared-rag/packs?${qs.toString()}`,
          { skipConfirm: true },
        );
        if (active) {
          setPacks(res.packs || []);
        }
      } catch {
        // fallback silently
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadPacks();
    return () => {
      active = false;
    };
  }, [family, countryCode]);

  const { matchingPacks, otherPacks } = useMemo(() => {
    if (!levelHint.trim()) {
      return { matchingPacks: packs, otherPacks: [] as SharedKnowledgePack[] };
    }
    const matched: SharedKnowledgePack[] = [];
    const others: SharedKnowledgePack[] = [];
    for (const p of packs) {
      if (doesPackMatchAcademicLevel(p.levelOrSector, p.title, levelHint)) {
        matched.push(p);
      } else {
        others.push(p);
      }
    }
    return { matchingPacks: matched, otherPacks: others };
  }, [packs, levelHint]);

  // Automatically select matching class pack OR resolve/create missing class pack when levelHint or country changes
  useEffect(() => {
    if (loading) return;
    const trimmedLevel = levelHint.trim();
    if (!trimmedLevel) return;

    const isAcademic = family === 'pedagogy_tutor' || family === 'pedagogy_teacher';
    const levelTokens = extractAcademicLevelTokens(trimmedLevel);
    // For academic classes, wait until either a recognized class token exists or user typed >= 3 chars
    const readyToMatch = isAcademic ? levelTokens.length > 0 || trimmedLevel.length >= 3 : trimmedLevel.length >= 3;
    if (!readyToMatch) return;

    const syncKey = `${family}|${(countryCode || 'FR').toUpperCase()}|${canonicalLevelKey}`;
    if (lastAutoSyncKeyRef.current === syncKey) return;

    if (matchingPacks.length > 0) {
      lastAutoSyncKeyRef.current = syncKey;
      const matchingIds = new Set(matchingPacks.map((p) => p.id));
      const latestProfile = roleProfileRef.current;
      const currentIds = latestProfile.sharedPackIds || [];

      // Keep any user-selected custom packs that match this level, otherwise auto-select the best official match
      const preservedMatching = currentIds.filter((id) => matchingIds.has(id));
      const nextIds = preservedMatching.length > 0 ? preservedMatching : [matchingPacks[0].id];

      const sameSelection =
        currentIds.length === nextIds.length && nextIds.every((id) => currentIds.includes(id));

      if (!sameSelection) {
        onChangeRef.current({
          ...latestProfile,
          sharedPackIds: nextIds,
        });
      }
      setExpandedPackId(matchingPacks[0].id);
      setShowOtherLevels(false);
      setStatusNote(
        `Programme « ${matchingPacks[0].title} » activé automatiquement pour « ${trimmedLevel} » (${matchingPacks[0].chapters.length} chapitres · 0 crédit).`,
      );
      return;
    }

    // No pack exists yet for this class/level -> auto-resolve/create once (debounced, 0 user credit)
    const timer = setTimeout(async () => {
      if (lastAutoSyncKeyRef.current === syncKey) return;
      lastAutoSyncKeyRef.current = syncKey;
      setResolving(true);
      setErrorMsg(null);
      try {
        const latestProfile = roleProfileRef.current;
        const res = await apiFetch<{
          pack: SharedKnowledgePack;
          cacheHit: boolean;
          generatedByAi: boolean;
        }>('/api/shared-rag/packs/resolve', {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            roleFamily: family,
            roleTitle: title,
            department,
            countryCode: countryCode || 'FR',
            levelOrSector: trimmedLevel,
            subject: latestProfile.specificContext?.subjects || undefined,
          }),
        });
        const resolvedPack = res.pack;
        setPacks((prev) => {
          const filtered = prev.filter((p) => p.id !== resolvedPack.id);
          return [resolvedPack, ...filtered];
        });
        const newestProfile = roleProfileRef.current;
        onChangeRef.current({
          ...newestProfile,
          sharedPackIds: [resolvedPack.id],
        });
        setExpandedPackId(resolvedPack.id);
        setShowOtherLevels(false);
        setStatusNote(
          res.cacheHit
            ? `Programme « ${resolvedPack.title} » trouvé automatiquement (${resolvedPack.chapters.length} chapitres · 0 crédit).`
            : `Programme « ${resolvedPack.title} » préparé une fois et partagé pour « ${trimmedLevel} » (${resolvedPack.chapters.length} chapitres · 0 crédit).`,
        );
      } catch {
        // reset key so manual retry can run
        lastAutoSyncKeyRef.current = '';
      } finally {
        setResolving(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [loading, family, countryCode, levelHint, canonicalLevelKey, matchingPacks, organizationId, title, department]);

  function togglePackId(packId: string) {
    const exists = selectedPackIds.includes(packId);
    const nextIds = exists
      ? selectedPackIds.filter((id) => id !== packId)
      : [...selectedPackIds, packId];
    onChangeRoleProfile({
      ...roleProfile,
      sharedPackIds: nextIds,
    });
  }

  async function handleAutoMatchOrResolvePack() {
    const targetLevel =
      levelHint.trim() ||
      (family === 'pedagogy_tutor' || family === 'pedagogy_teacher'
        ? '4ème'
        : title || 'Référentiel Métier');
    setResolving(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      const res = await apiFetch<{
        pack: SharedKnowledgePack;
        cacheHit: boolean;
        generatedByAi: boolean;
      }>('/api/shared-rag/packs/resolve', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId,
          roleFamily: family,
          roleTitle: title,
          department,
          countryCode: countryCode || 'FR',
          levelOrSector: targetLevel,
          subject: roleProfile.specificContext?.subjects || undefined,
        }),
      });
      const resolvedPack = res.pack;
      setPacks((prev) => {
        const filtered = prev.filter((p) => p.id !== resolvedPack.id);
        return [resolvedPack, ...filtered];
      });
      const matchingIds = new Set(matchingPacks.map((p) => p.id));
      const kept = levelHint.trim()
        ? selectedPackIds.filter((id) => matchingIds.has(id) && id !== resolvedPack.id)
        : selectedPackIds.filter((id) => id !== resolvedPack.id);
      onChangeRoleProfile({
        ...roleProfile,
        sharedPackIds: [...kept, resolvedPack.id],
      });
      setExpandedPackId(resolvedPack.id);
      setStatusNote(
        res.cacheHit
          ? `Pack trouvé instantanément dans la base mutualisée (${resolvedPack.title}) — 0 crédit consommé !`
          : `Nouveau pack « ${resolvedPack.title} » préparé une fois pour toute la communauté (${res.generatedByAi ? 'indexé par la plateforme à 0 crédit utilisateur' : 'modèle officiel instantané'}).`,
      );
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setErrorMsg(err?.message || 'Impossible de préparer ce pack pour le moment.');
      }
    } finally {
      setResolving(false);
    }
  }

  async function handleExtractToc(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!organizationId) {
      setErrorMsg('Enregistrez d’abord le poste ou sélectionnez une organisation active.');
      return;
    }
    if (!tocTitle.trim() && !tocFile && !tocRawText.trim()) {
      setErrorMsg('Ajoutez un titre, une photo/PDF de sommaire ou collez la table des matières.');
      return;
    }

    setExtractingToc(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      const formData = new FormData();
      formData.append('organizationId', organizationId);
      if (agentId) formData.append('agentId', agentId);
      formData.append('title', tocTitle.trim() || tocFile?.name || 'Sommaire de cours');
      if (tocSubject.trim()) formData.append('subject', tocSubject.trim());
      formData.append('roleFamily', family);
      formData.append('countryCode', countryCode || 'FR');
      formData.append('levelOrSector', levelHint || title || 'Général');
      if (tocRawText.trim()) formData.append('rawText', tocRawText.trim());
      if (tocFile) formData.append('file', tocFile);
      formData.append('shareToPublicCatalog', shareToCatalog ? 'true' : 'false');

      const res = await apiFetch<{
        tocRecord: TocSyllabusRecord;
        extractedByAi: boolean;
        sharedContribution?: SharedKnowledgePack | null;
      }>('/api/shared-rag/extract-toc', {
        method: 'POST',
        skipConfirm: true,
        body: formData,
      });

      const nextSyllabi = [...(roleProfile.tocSyllabi || []), res.tocRecord];
      onChangeRoleProfile({
        ...roleProfile,
        tocSyllabi: nextSyllabi,
      });

      setStatusNote(
        `Sommaire « ${res.tocRecord.title} » (${res.tocRecord.chapters.length} chapitres) indexé dans votre RAG privé${
          res.sharedContribution ? ' et proposé pour validation Admin au catalogue pays' : ''
        }.`,
      );
      setTocTitle('');
      setTocSubject('');
      setTocRawText('');
      setTocFile(null);
      setShowTocScanner(false);
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setErrorMsg(err?.message || 'Erreur lors de l’indexation du sommaire.');
      }
    } finally {
      setExtractingToc(false);
    }
  }

  function renderPackCard(pack: SharedKnowledgePack) {
    const active = selectedPackIds.includes(pack.id);
    const expanded = expandedPackId === pack.id;
    return (
      <div
        key={pack.id}
        className={`rounded-lg border p-2.5 transition-colors space-y-1.5 ${
          active
            ? 'border-emerald-600 bg-white dark:bg-slate-900 shadow-xs'
            : 'border-slate-200/90 dark:border-slate-800 bg-white/75 dark:bg-slate-900/50'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <label className="flex items-start gap-2 cursor-pointer min-w-0">
            <input
              type="checkbox"
              checked={active}
              onChange={() => togglePackId(pack.id)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700"
            />
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                {pack.title}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="px-1.5 py-0.2 bg-emerald-100/80 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded font-semibold">
                  {pack.countryCode} · {pack.levelOrSector}
                </span>
                <span>{pack.chapters.length} chapitres</span>
                <span>· {pack.usageCount} utilisations</span>
              </div>
            </div>
          </label>
          <button
            type="button"
            onClick={() => setExpandedPackId(expanded ? null : pack.id)}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            title="Voir les chapitres inclus"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {expanded && (
          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
            <p>{pack.summary}</p>
            <ul className="space-y-0.5 pl-3 list-disc">
              {pack.chapters.map((ch, idx) => (
                <li key={idx}>{ch}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-3 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="font-bold text-emerald-950 dark:text-emerald-200 inline-flex items-center gap-1.5">
            <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Packs Programmes & Savoirs Mutualisés (0 capture · 0 crédit)
          </div>
          <p className="text-[11px] text-emerald-900/80 dark:text-emerald-300/80 mt-0.5">
            {levelHint.trim()
              ? `Filtré et chargé automatiquement pour « ${levelHint.trim()} » (${countryCode}) sans rescanner vos manuels ni dépenser vos crédits.`
              : 'Indexé 1 fois, réutilisé par tous les utilisateurs du même pays et niveau sans rescanner vos manuels ni dépenser vos crédits.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={resolving}
            onClick={handleAutoMatchOrResolvePack}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5 text-[11px]"
          >
            {resolving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            {levelHint
              ? `Recharger pack « ${levelHint} » (0 cr.)`
              : 'Auto-charger le pack adapté (0 cr.)'}
          </button>
          <button
            type="button"
            onClick={() => setShowTocScanner((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-200 font-semibold inline-flex items-center gap-1 text-[11px]"
          >
            <FileUp className="w-3.5 h-3.5" />
            Scan Sommaire Rapide
          </button>
        </div>
      </div>

      {statusNote && (
        <div className="p-2.5 rounded-lg bg-white/90 dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
          {statusNote}
        </div>
      )}
      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Available Shared Packs List (filtered dynamically by levelHint when provided) */}
      {loading || resolving ? (
        <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
          {resolving
            ? `Chargement automatique du programme « ${levelHint} » (${countryCode})...`
            : `Chargement des packs partagés (${countryCode})...`}
        </div>
      ) : matchingPacks.length > 0 ? (
        <div className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {matchingPacks.map(renderPackCard)}
          </div>
          {otherPacks.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowOtherLevels((v) => !v)}
                className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 hover:underline inline-flex items-center gap-1"
              >
                {showOtherLevels ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {showOtherLevels
                  ? 'Masquer les autres classes / niveaux du pays'
                  : `Voir les ${otherPacks.length} autres classes / niveaux disponibles (${countryCode})`}
              </button>
              {showOtherLevels && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2 opacity-90">
                  {otherPacks.map(renderPackCard)}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-dashed border-emerald-300 dark:border-emerald-800 text-[11px] text-slate-600 dark:text-slate-300">
            Aucun pack pré-enregistré exact pour ({countryCode} · {levelHint || family}). Cliquez sur{' '}
            <strong>« Recharger pack (0 cr.) »</strong> pour le générer une fois et l’activer gratuitement.
          </div>
          {otherPacks.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOtherLevels((v) => !v)}
              className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 hover:underline inline-flex items-center gap-1"
            >
              {showOtherLevels ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {showOtherLevels
                ? 'Masquer les autres classes du pays'
                : `Voir les ${otherPacks.length} autres classes du pays (${countryCode})`}
            </button>
          )}
          {showOtherLevels && otherPacks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {otherPacks.map(renderPackCard)}
            </div>
          )}
        </div>
      )}

      {/* Linked custom TOC Syllabi badges */}
      {(roleProfile.tocSyllabi || []).length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5 text-emerald-700" /> Sommaires privés indexés :
          </span>
          {(roleProfile.tocSyllabi || []).map((t) => (
            <span
              key={t.id}
              className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-medium text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1"
            >
              <Check className="w-3 h-3 text-emerald-600" />
              {t.title} ({t.chapters.length} chap.)
            </span>
          ))}
        </div>
      )}

      {/* Fast TOC Scanner Collapsible Form */}
      {showTocScanner && (
        <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              Scan Sommaire Rapide (1 seule photo du sommaire ou copier-coller — pas tout le livre !)
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={tocTitle}
              onChange={(e) => setTocTitle(e.target.value)}
              placeholder="Titre (ex : Manuel Maths 3ème CIAM ou Cahier Physique)"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={tocSubject}
              onChange={(e) => setTocSubject(e.target.value)}
              placeholder="Matière / Domaine (ex : Mathématiques)"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
            <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <Upload className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="truncate text-[11px] text-slate-700 dark:text-slate-300">
                {tocFile ? tocFile.name : 'Choisir photo sommaire, PDF ou TXT (optionnel)'}
              </span>
              <input
                type="file"
                accept="image/*,.pdf,.txt,.md,.csv"
                onChange={(e) => setTocFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={shareToCatalog}
                onChange={(e) => setShareToCatalog(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              Proposer aussi au catalogue partagé du pays (après validation Admin)
            </label>
          </div>

          <textarea
            rows={3}
            value={tocRawText}
            onChange={(e) => setTocRawText(e.target.value)}
            placeholder="Ou collez directement la liste des chapitres / sommaire ici (1 ligne par chapitre)..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTocScanner(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={extractingToc}
              onClick={() => handleExtractToc()}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
            >
              {extractingToc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Indexer ce sommaire dans le RAG
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
