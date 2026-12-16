import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { AgentRoleProfile } from '../shared/types';
import {
  getRoleBlueprintsForJob,
  hydrateRoleBlueprintPrompt,
  type RoleBlueprint,
} from '../shared/roleBlueprintsCatalog';

interface RoleDNAStudioModalProps {
  title: string;
  department: string;
  agentName?: string;
  roleProfile: AgentRoleProfile;
  onSelectBlueprint: (blueprint: RoleBlueprint, hydratedPrompt: string) => void;
  onClose: () => void;
}

export const RoleDNAStudioModal: React.FC<RoleDNAStudioModalProps> = ({
  title,
  department,
  agentName,
  roleProfile,
  onSelectBlueprint,
  onClose,
}) => {
  const { familyLabel, blueprints } = useMemo(
    () => getRoleBlueprintsForJob(title || 'Agent', department || ''),
    [title, department],
  );

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [previewBp, setPreviewBp] = useState<RoleBlueprint>(() => {
    const active = blueprints.find((b) => b.id === roleProfile.selectedBlueprintId);
    return active || blueprints[0];
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    blueprints.forEach((b) => set.add(b.categoryTag));
    return ['all', ...Array.from(set)];
  }, [blueprints]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return blueprints.filter((bp) => {
      if (selectedCategory !== 'all' && bp.categoryTag !== selectedCategory) return false;
      if (!q) return true;
      const hay = `${bp.title} ${bp.categoryTag} ${bp.postureTag} ${bp.summary} ${bp.recommendedContextHint} ${bp.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [blueprints, query, selectedCategory]);

  const hydratedPreviewPrompt = useMemo(
    () =>
      previewBp
        ? hydrateRoleBlueprintPrompt(previewBp, {
            agentName,
            title,
            department,
            interventionCountry: roleProfile.interventionCountry,
            specificContext: roleProfile.specificContext,
          })
        : '',
    [previewBp, agentName, title, department, roleProfile.interventionCountry, roleProfile.specificContext],
  );

  function handleApply(bp: RoleBlueprint) {
    const prompt = hydrateRoleBlueprintPrompt(bp, {
      agentName,
      title,
      department,
      interventionCountry: roleProfile.interventionCountry,
      specificContext: roleProfile.specificContext,
    });
    onSelectBlueprint(bp, prompt);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-sky-50 via-white to-indigo-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/30">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-sky-700 text-white">
                <Sparkles className="w-3 h-3" /> {blueprints.length} Rôles Experts Prêts (0 crédit IA)
              </span>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Filière : {familyLabel}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
              Studio ADN du Rôle · Sélectionnez & personnalisez pour « {title || 'Ce poste'} »
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Rechercher parmi les ${blueprints.length} rôles (ex : Kofi, socratique, BEPC, maths, SYSCOHADA, fiscal, closing...)`}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="sm:w-64 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium"
          >
            <option value="all">Toutes les spécialités ({blueprints.length})</option>
            {categories
              .filter((c) => c !== 'all')
              .map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
          </select>
        </div>

        {/* Split body: List on left, Hydrated Preview on right */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-7 overflow-y-auto p-4 space-y-2 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {filtered.length} rôle(s) affiché(s) — cliquez pour prévisualiser ou injecter immédiatement
            </div>
            {filtered.map((bp) => {
              const isPreviewed = previewBp?.id === bp.id;
              const isCurrentlyApplied = roleProfile.selectedBlueprintId === bp.id;
              return (
                <div
                  key={bp.id}
                  onClick={() => setPreviewBp(bp)}
                  className={`p-3 rounded-xl border cursor-pointer transition-colors space-y-1.5 ${
                    isPreviewed
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30 dark:border-sky-500'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-300 dark:hover:border-sky-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {bp.isFlagship && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                            ★ Modèle Phare
                          </span>
                        )}
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {bp.categoryTag}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300">
                          {bp.postureTag}
                        </span>
                        {isCurrentlyApplied && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 inline-flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> Actif
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                        {bp.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleApply(bp);
                      }}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Wand2 className="w-3 h-3" /> Choisir
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {bp.summary}
                  </p>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Idéal pour : <span className="font-medium text-slate-700 dark:text-slate-300">{bp.recommendedContextHint}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Hydrated Prompt Preview */}
          <div className="lg:col-span-5 flex flex-col min-h-0 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3 overflow-y-auto">
            {previewBp ? (
              <>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    Aperçu hydraté avec vos paramètres
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {previewBp.title}
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Dès que vous cliquez sur « Appliquer ce rôle », ce prompt complet est injecté dans le champ du poste sans aucun appel IA et reste 100% modifiable.
                  </p>
                </div>

                <div className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-[11px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed font-sans overflow-y-auto max-h-[45vh]">
                  {hydratedPreviewPrompt}
                </div>

                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-[11px] text-emerald-900 dark:text-emerald-200">
                  <div className="font-semibold mb-0.5">Consigne rapide ajoutée automatiquement :</div>
                  <p>{previewBp.defaultInstructions}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleApply(previewBp)}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm"
                >
                  <Check className="w-4 h-4" />
                  Appliquer ce rôle au poste (modifiable ensuite)
                </button>
              </>
            ) : (
              <div className="text-xs text-slate-500">Sélectionnez un rôle à gauche pour l’inspecter.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
