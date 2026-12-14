import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Globe2,
  KeyRound,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AgentPlatformAccessGrant,
  AgentRoleProfile,
  CmsConnection,
  CmsProvider,
  CustomNeedField,
  SupportedLanguage,
} from '../shared/types';
import {
  PLATFORM_CONNECTORS_CATALOG,
  PLATFORM_SCOPE_OPTIONS,
  buildExpertSystemPrompt,
  findCountrySpec,
  getConnectorSpec,
  getRoleContextFields,
  getSuggestedPlatformGrants,
} from '../shared/roleIntelligence';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { CountrySelect } from './CountrySelect';
import { RoleAiModelSelector } from './RoleAiModelSelector';

interface RoleConfigFieldsProps {
  organizationId?: string;
  currency?: SupportedCurrency;
  language?: SupportedLanguage;
  title: string;
  department: string;
  responsibilities?: string[];
  defaultCountry?: string;
  value: AgentRoleProfile;
  onChange: (next: AgentRoleProfile) => void;
  availableConnectors?: CmsConnection[];
  compact?: boolean;
}

export const RoleConfigFields: React.FC<RoleConfigFieldsProps> = ({
  organizationId,
  currency = 'EUR',
  language = 'fr',
  title,
  department,
  responsibilities = [],
  defaultCountry = 'FR',
  value,
  onChange,
  availableConnectors = [],
  compact = false,
}) => {
  const [showMasterPrompt, setShowMasterPrompt] = useState(false);
  const [platformToAdd, setPlatformToAdd] = useState<CmsProvider | ''>('');

  const resolvedCountry = value.interventionCountry || defaultCountry || 'FR';
  const countrySpec = useMemo(() => findCountrySpec(resolvedCountry), [resolvedCountry]);
  const contextFields = useMemo(
    () => getRoleContextFields(title || 'Agent', department || ''),
    [title, department],
  );

  const generatedPrompt = useMemo(
    () =>
      buildExpertSystemPrompt({
        title: title || 'Spécialiste',
        department,
        responsibilities,
        interventionCountry: resolvedCountry,
        specificContext: value.specificContext,
        customNeeds: value.customNeeds,
      }),
    [title, department, responsibilities, resolvedCountry, value.specificContext, value.customNeeds],
  );

  const grants = useMemo<AgentPlatformAccessGrant[]>(() => {
    if (value.platformAccessGrants && value.platformAccessGrants.length > 0) {
      return value.platformAccessGrants;
    }
    return getSuggestedPlatformGrants(title || '', department || '');
  }, [value.platformAccessGrants, title, department]);

  useEffect(() => {
    if (!value.expertSystemPrompt && title.trim()) {
      onChange({
        ...value,
        interventionCountry: resolvedCountry,
        expertSystemPrompt: generatedPrompt,
        platformAccessGrants: grants,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  const unaddedPlatforms = useMemo(() => {
    const existing = new Set(grants.map((g) => g.provider));
    return PLATFORM_CONNECTORS_CATALOG.filter((c) => !existing.has(c.provider));
  }, [grants]);

  function updateField<K extends keyof AgentRoleProfile>(key: K, fieldVal: AgentRoleProfile[K]) {
    onChange({
      ...value,
      interventionCountry: resolvedCountry,
      expertSystemPrompt: value.expertSystemPrompt || generatedPrompt,
      platformAccessGrants: grants,
      [key]: fieldVal,
    });
  }

  function handleCountryChange(nextCountry: string) {
    const refreshedPrompt = buildExpertSystemPrompt({
      title: title || 'Spécialiste',
      department,
      responsibilities,
      interventionCountry: nextCountry,
      specificContext: value.specificContext,
      customNeeds: value.customNeeds,
    });
    onChange({
      ...value,
      interventionCountry: nextCountry,
      expertSystemPrompt: refreshedPrompt,
      platformAccessGrants: grants,
    });
  }

  function handleContextFieldChange(key: string, val: string) {
    const nextCtx = { ...(value.specificContext || {}) };
    if (val) nextCtx[key] = val;
    else delete nextCtx[key];
    updateField('specificContext', nextCtx);
  }

  function handleAddCustomNeed() {
    const nextNeeds: CustomNeedField[] = [
      ...(value.customNeeds || []),
      { id: `need-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, label: '', value: '' },
    ];
    updateField('customNeeds', nextNeeds);
  }

  function handleUpdateCustomNeed(id: string, patch: Partial<CustomNeedField>) {
    const nextNeeds = (value.customNeeds || []).map((n) => (n.id === id ? { ...n, ...patch } : n));
    updateField('customNeeds', nextNeeds);
  }

  function handleRemoveCustomNeed(id: string) {
    const nextNeeds = (value.customNeeds || []).filter((n) => n.id !== id);
    updateField('customNeeds', nextNeeds);
  }

  function handleToggleGrantEnabled(provider: CmsProvider) {
    const matchedConn = availableConnectors.find((c) => c.provider === provider);
    const nextGrants = grants.map((g) =>
      g.provider === provider
        ? {
            ...g,
            enabled: !g.enabled,
            connectorId: g.connectorId || matchedConn?.id,
          }
        : g,
    );
    updateField('platformAccessGrants', nextGrants);
  }

  function handleToggleGrantScope(provider: CmsProvider, scopeId: string) {
    const nextGrants = grants.map((g) => {
      if (g.provider !== provider) return g;
      const has = g.scopes.includes(scopeId);
      const scopes = has ? g.scopes.filter((s) => s !== scopeId) : [...g.scopes, scopeId];
      return { ...g, scopes };
    });
    updateField('platformAccessGrants', nextGrants);
  }

  function handleToggleGrantApproval(provider: CmsProvider) {
    const nextGrants = grants.map((g) =>
      g.provider === provider ? { ...g, requireHumanApproval: !g.requireHumanApproval } : g,
    );
    updateField('platformAccessGrants', nextGrants);
  }

  function handleAddPlatformGrant() {
    if (!platformToAdd) return;
    const spec = getConnectorSpec(platformToAdd);
    const matchedConn = availableConnectors.find((c) => c.provider === platformToAdd);
    const nextGrant: AgentPlatformAccessGrant = {
      connectorId: matchedConn?.id,
      provider: spec.provider,
      label: spec.label,
      scopes: spec.availableScopes.slice(0, 2),
      requireHumanApproval: true,
      enabled: true,
    };
    updateField('platformAccessGrants', [...grants, nextGrant]);
    setPlatformToAdd('');
  }

  function handleRemovePlatformGrant(provider: CmsProvider) {
    updateField(
      'platformAccessGrants',
      grants.filter((g) => g.provider !== provider),
    );
  }

  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 ${
        compact ? 'p-3.5 space-y-4' : 'p-4 sm:p-5 space-y-5'
      } text-xs`}
    >
      {/* 1. Pays d'intervention & Cadre réglementaire */}
      <div className="space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <label className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
            <Globe2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            Pays d’intervention (lois, fiscalité, codes & programmes applicables)
          </label>
          <div className="w-full lg:w-auto">
            <CountrySelect
              value={resolvedCountry}
              onChange={handleCountryChange}
              showContinentFilter
              className="w-full sm:w-64 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium"
            />
          </div>
        </div>
        {countrySpec && (
          <p className="text-[11px] text-sky-800 dark:text-sky-300 bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-900 rounded-lg px-3 py-2">
            Référentiel ({countrySpec.continent}) : <span className="font-medium">{countrySpec.regulatoryHint}</span> — l’agent vérifiera ces textes en vigueur lors de ses missions.
          </p>
        )}
      </div>

      {/* 2. Besoins & Contexte spécifique du métier */}
      <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
        <div className="font-semibold text-slate-900 dark:text-slate-100">
          Paramètres & besoins spécifiques du poste ({title || 'Nouveau poste'})
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {contextFields.map((field) => (
            <div key={field.key} className={field.multiline ? 'sm:col-span-2' : ''}>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {field.label}
              </label>
              {field.multiline ? (
                <textarea
                  rows={2}
                  value={value.specificContext?.[field.key] || ''}
                  onChange={(e) => handleContextFieldChange(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              ) : (
                <input
                  type="text"
                  value={value.specificContext?.[field.key] || ''}
                  onChange={(e) => handleContextFieldChange(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              )}
            </div>
          ))}
        </div>

        {/* Champs complémentaires libres */}
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Besoins ou informations complémentaires personnalisés (si un champ manque ci-dessus)
            </span>
            <button
              type="button"
              onClick={handleAddCustomNeed}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
              Ajouter un besoin / info
            </button>
          </div>
          {(value.customNeeds || []).map((need) => (
            <div key={need.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={need.label}
                onChange={(e) => handleUpdateCustomNeed(need.id, { label: e.target.value })}
                placeholder="Intitulé du besoin (ex : Moyenne trimestre 1)"
                className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={need.value}
                onChange={(e) => handleUpdateCustomNeed(need.id, { value: e.target.value })}
                placeholder="Détail ou valeur à respecter"
                className="sm:col-span-6 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => handleRemoveCustomNeed(need.id)}
                title="Retirer cette information"
                className="sm:col-span-1 p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Instructions Expert Préprogrammées & Instructions Utilisateur */}
      <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
        <div>
          <label className="block font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Vos instructions & consignes spécifiques pour cet agent
          </label>
          <textarea
            rows={2}
            value={value.userInstructions || ''}
            onChange={(e) => updateField('userInstructions', e.target.value)}
            placeholder="Ajoutez ici vos règles internes, votre ton, vos interdits ou priorités propres à votre activité..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowMasterPrompt((v) => !v)}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-400"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
              <span>Instructions Expert pré-programmées pour ce métier</span>
              {showMasterPrompt ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => updateField('expertSystemPrompt', generatedPrompt)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline"
            >
              <RotateCcw className="w-3 h-3" /> Réinitialiser prompt expert
            </button>
          </div>
          {showMasterPrompt && (
            <textarea
              rows={5}
              value={value.expertSystemPrompt || generatedPrompt}
              onChange={(e) => updateField('expertSystemPrompt', e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-[11px] leading-relaxed"
            />
          )}
        </div>
      </div>

      {/* 4. Extensions & Accès Plateformes Préconfigurés */}
      <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Accès plateformes, sites & messageries autorisés pour ce poste
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Activez uniquement les plateformes et droits exacts nécessaires (ex. Facebook, WhatsApp, site ou application complète).
            </p>
          </div>
          {unaddedPlatforms.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <select
                value={platformToAdd}
                onChange={(e) => setPlatformToAdd(e.target.value as CmsProvider | '')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-[11px]"
              >
                <option value="">+ Ajouter une plateforme...</option>
                {unaddedPlatforms.map((p) => (
                  <option key={p.provider} value={p.provider}>
                    {p.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!platformToAdd}
                onClick={handleAddPlatformGrant}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 font-medium text-[11px]"
              >
                Ajouter
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {grants.map((grant) => {
            const spec = getConnectorSpec(grant.provider);
            const matchedConn = availableConnectors.find((c) => c.provider === grant.provider);
            return (
              <div
                key={grant.provider}
                className={`p-3 rounded-lg border transition-colors space-y-2 ${
                  grant.enabled
                    ? 'border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900'
                    : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-2 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={grant.enabled}
                      onChange={() => handleToggleGrantEnabled(grant.provider)}
                      className="mt-0.5 rounded border-slate-300 text-sky-700"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {spec.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {matchedConn ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Connectée ({matchedConn.label})
                          </span>
                        ) : (
                          <span>À relier dans « Extensions, Sites & Appareils »</span>
                        )}
                      </div>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleRemovePlatformGrant(grant.provider)}
                    title="Retirer cette plateforme"
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {grant.enabled && (
                  <div className="space-y-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <div className="grid grid-cols-1 gap-1">
                      {spec.availableScopes.map((scopeId) => {
                        const scopeMeta = PLATFORM_SCOPE_OPTIONS.find((s) => s.id === scopeId);
                        const checked = grant.scopes.includes(scopeId);
                        return (
                          <label
                            key={scopeId}
                            className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleGrantScope(grant.provider, scopeId)}
                              className="rounded border-slate-300 text-sky-700"
                            />
                            <span>{scopeMeta?.label || scopeId}</span>
                          </label>
                        );
                      })}
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={grant.requireHumanApproval}
                        onChange={() => handleToggleGrantApproval(grant.provider)}
                        className="rounded border-slate-300"
                      />
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Exiger validation humaine avant publication / déploiement
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Cerveau IA conseillé & estimation de coûts (Optionnel) */}
      <RoleAiModelSelector
        organizationId={organizationId}
        title={title}
        department={department}
        currency={currency}
        language={language}
        value={value.aiModelPreference}
        onChange={(nextPref) => updateField('aiModelPreference', nextPref)}
        compact={compact}
      />
    </div>
  );
};
