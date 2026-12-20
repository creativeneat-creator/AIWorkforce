import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Calendar,
  Check,
  Copy,
  Download,
  HeartPulse,
  Loader2,
  Pill,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_STUDIO_PRICING_MATRIX,
  REPAIR_ERROR_CODES_KB,
  buildMedicationScheduleSvg,
  buildPlumbingHydraulicSvg,
  buildPregnancyMilestones,
  calculateAcBtu,
  calculateBmi,
  calculatePlumbingPlan,
  calculateSolarSizing,
  computeEffectiveTierCost,
  estimateTierXof,
  type MedicalAppointmentRecord,
  type PharmacyStockRecord,
  type RepairCategoryId,
  type RepairTicketRecord,
  type StudioPricingMatrix,
} from '../shared/verticalStudios';
import { apiFetch } from '../lib/supabaseClient';
import { StudioMicroPacksBar } from './StudioMicroPacksBar';
import { BtpStudioMainWorkspace } from './BtpStudioMainWorkspace';
import { MedicalTwin3DPanel, RepairTwin3DPanel } from './StudioUniversal3DWorkbench';

export type VerticalStudioDomain = 'btp_painting' | 'repair_universal' | 'medical_health';

export interface VerticalArsenalStudioViewProps {
  organizationId: string;
  domain: VerticalStudioDomain;
  currency?: 'XOF' | 'EUR' | 'USD';
  onShareToChat?: (text: string) => void;
  onRefreshWorkspace?: () => Promise<void> | void;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const REPAIR_CATEGORY_LABELS: Record<RepairCategoryId, string> = {
  auto: 'Auto (Thermique/Hybride/EV)',
  moto: 'Moto (Carbu/FI/Électrique)',
  cold_hvac: 'Froid, Frigo & Clim',
  electronics: 'Électronique, TV & Solaire',
  plumbing: 'Plomberie & Sanitaire',
};

export const VerticalArsenalStudioView: React.FC<VerticalArsenalStudioViewProps> = ({
  organizationId,
  domain,
  currency = 'XOF',
  onShareToChat,
  onRefreshWorkspace,
}) => {
  const [pricing, setPricing] = useState<StudioPricingMatrix>(DEFAULT_STUDIO_PRICING_MATRIX);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiOutput, setAiOutput] = useState<{
    text?: string;
    imageDataUrl?: string | null;
    cached?: boolean;
    creditsCharged?: number;
    notice?: string;
  } | null>(null);

  const loadPricing = useCallback(async () => {
    try {
      const res = await apiFetch<{ pricing: StudioPricingMatrix }>('/api/studios/pricing');
      if (res?.pricing) setPricing(res.pricing);
    } catch {
      // safe fallback already set
    }
  }, []);

  useEffect(() => {
    void loadPricing();
    const onUpdated = () => void loadPricing();
    window.addEventListener('geniis:studio-pricing-updated', onUpdated);
    return () => window.removeEventListener('geniis:studio-pricing-updated', onUpdated);
  }, [loadPricing]);

  useEffect(() => {
    setAiOutput(null);
    setAiError(null);
  }, [domain]);

  const studioSpec = pricing.studios[domain] || DEFAULT_STUDIO_PRICING_MATRIX.studios[domain];
  const tier1Cost = computeEffectiveTierCost(studioSpec, 'tier1');
  const tier2Cost = computeEffectiveTierCost(studioSpec, 'tier2');
  const tier1Xof = estimateTierXof(pricing, domain, 'tier1');
  const tier2Xof = estimateTierXof(pricing, domain, 'tier2');

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const runAiAssist = async (params: {
    tier: 'tier1' | 'tier2';
    mode: 'text' | 'image';
    prompt: string;
    systemContext: string;
    imageDataUrl?: string | null;
    accentHex?: string;
  }) => {
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await apiFetch<{
        text?: string;
        imageDataUrl?: string | null;
        cached?: boolean;
        creditsCharged?: number;
        notice?: string;
      }>('/api/studios/ai-assist', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          domain,
          tier: params.tier,
          mode: params.mode,
          prompt: params.prompt,
          systemContext: params.systemContext,
          imageDataUrl: params.imageDataUrl || null,
          accentHex: params.accentHex,
        }),
      });
      setAiOutput(res);
      if (onRefreshWorkspace) void onRefreshWorkspace();
    } catch (err: any) {
      setAiError(err?.message || 'Assistance IA indisponible pour le moment (0 crédit débité).');
    } finally {
      setAiBusy(false);
    }
  };

  if (!studioSpec.enabled) {
    return (
      <div className="p-6 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-100 space-y-2">
        <div className="font-bold">Cet atelier est temporairement désactivé par l’administrateur.</div>
        <p className="text-xs opacity-85">
          Revenez plus tard ou contactez l’équipe support pour réactiver « {studioSpec.label} ».
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Live Admin Pricing Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[11px] text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            Palier 0 : 0 cr. (Outils gratuits)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Palier 1 Éco : <strong>{tier1Cost} cr.</strong> (~{tier1Xof} FCFA)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Palier 2 HD/Expert : <strong>{tier2Cost} cr.</strong> (~{tier2Xof} FCFA)
          </span>
        </div>
        {studioSpec.promoDiscountPercent > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
            {studioSpec.promoLabel || `-${studioSpec.promoDiscountPercent}%`}
          </span>
        )}
      </div>

      {domain === 'btp_painting' && (
        <BtpStudioMainWorkspace
          organizationId={organizationId}
          pricing={pricing}
          aiBusy={aiBusy}
          aiError={aiError}
          aiOutput={aiOutput}
          onRunAi={runAiAssist}
          onCopy={copyText}
          copiedKey={copiedKey}
          onShareToChat={onShareToChat}
          onRefreshWorkspace={onRefreshWorkspace}
        />
      )}

      {domain === 'repair_universal' && (
        <RepairUniversalWorkspace
          organizationId={organizationId}
          tier1Cost={tier1Cost}
          tier2Cost={tier2Cost}
          aiBusy={aiBusy}
          aiError={aiError}
          aiOutput={aiOutput}
          onRunAi={runAiAssist}
          onCopy={copyText}
          copiedKey={copiedKey}
          onShareToChat={onShareToChat}
        />
      )}

      {domain === 'medical_health' && (
        <MedicalHealthWorkspace
          organizationId={organizationId}
          tier1Cost={tier1Cost}
          tier2Cost={tier2Cost}
          aiBusy={aiBusy}
          aiError={aiError}
          aiOutput={aiOutput}
          onRunAi={runAiAssist}
          onCopy={copyText}
          copiedKey={copiedKey}
          onShareToChat={onShareToChat}
        />
      )}

      <StudioMicroPacksBar
        organizationId={organizationId}
        domain={domain}
        currency={currency}
        matrix={pricing}
        onRefreshWorkspace={onRefreshWorkspace}
      />
    </div>
  );
};

// ============================================================================
// 1. ARCHIVE BTP REMPLACÉE PAR BtpStudioMainWorkspace (2D↔3D CAD + Peintre Pro)
// ============================================================================

interface SubWorkspaceProps {
  organizationId: string;
  tier1Cost: number;
  tier2Cost: number;
  aiBusy: boolean;
  aiError: string | null;
  aiOutput: {
    text?: string;
    imageDataUrl?: string | null;
    cached?: boolean;
    creditsCharged?: number;
    notice?: string;
  } | null;
  onRunAi: (params: {
    tier: 'tier1' | 'tier2';
    mode: 'text' | 'image';
    prompt: string;
    systemContext: string;
    imageDataUrl?: string | null;
    accentHex?: string;
  }) => Promise<void>;
  onCopy: (key: string, text: string) => void;
  copiedKey: string | null;
  onShareToChat?: (text: string) => void;
}

// ============================================================================
// 2. DÉPANNAGE & RÉPARATION UNIVERSEL
// ============================================================================

const RepairUniversalWorkspace: React.FC<SubWorkspaceProps> = ({
  organizationId,
  tier1Cost,
  tier2Cost,
  aiBusy,
  aiError,
  aiOutput,
  onRunAi,
  onCopy,
  copiedKey,
  onShareToChat,
}) => {
  const [tab, setTab] = useState<'kb' | 'twin3d' | 'calcs' | 'tickets'>('kb');
  const [categoryFilter, setCategoryFilter] = useState<RepairCategoryId | 'all'>('all');
  const [searchCode, setSearchCode] = useState('');
  const [symptomInput, setSymptomInput] = useState('');
  const [equipModel, setEquipModel] = useState('');

  // Calculators state
  const [calcMode, setCalcMode] = useState<'ac' | 'solar' | 'plumbing'>('ac');
  const [acL, setAcL] = useState(5);
  const [acW, setAcW] = useState(4);
  const [acH, setAcH] = useState(2.8);
  const [acOcc, setAcOcc] = useState(2);
  const [acSun, setAcSun] = useState<'ombre' | 'normal' | 'fort_soleil'>('normal');
  const [solDailyWh, setSolDailyWh] = useState(3200);
  const [solPeakW, setSolPeakW] = useState(1500);
  const [solAutonomy, setSolAutonomy] = useState(1);
  const [solSunH, setSolSunH] = useState(5);
  const [solVolt, setSolVolt] = useState<12 | 24 | 48>(24);
  const [plumbFixtures, setPlumbFixtures] = useState(3);
  const [plumbLen, setPlumbLen] = useState(10);
  const [plumbElev, setPlumbElev] = useState(4);
  const [plumbType, setPlumbType] = useState<'pvc_evacuation' | 'pex_alimentation' | 'multicouche'>('pvc_evacuation');

  // Tickets state (ZERO demo rows)
  const [tickets, setTickets] = useState<RepairTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [savingTicket, setSavingTicket] = useState(false);
  const [ticketDraft, setTicketDraft] = useState({
    category: 'auto' as RepairCategoryId,
    clientName: '',
    clientPhone: '',
    equipmentLabel: '',
    identifier: '',
    errorCode: '',
    symptoms: '',
    quotedXof: 0,
    guaranteeDays: 30,
    nextMaintenanceDate: '',
  });

  const filteredCodes = useMemo(() => {
    const q = searchCode.trim().toLowerCase();
    return REPAIR_ERROR_CODES_KB.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return `${entry.code} ${entry.brand} ${entry.title} ${entry.likelyCauses.join(' ')}`.toLowerCase().includes(q);
    });
  }, [categoryFilter, searchCode]);

  const acRes = useMemo(
    () => calculateAcBtu({ lengthM: acL, widthM: acW, heightM: acH, occupants: acOcc, sunExposure: acSun, appliancesCount: 1 }),
    [acL, acW, acH, acOcc, acSun],
  );
  const solRes = useMemo(
    () => calculateSolarSizing({ dailyWhLoad: solDailyWh, peakWatts: solPeakW, autonomyDays: solAutonomy, sunHoursPerDay: solSunH, systemVoltage: solVolt }),
    [solDailyWh, solPeakW, solAutonomy, solSunH, solVolt],
  );
  const plumbRes = useMemo(
    () => calculatePlumbingPlan({ fixturesCount: plumbFixtures, runLengthM: plumbLen, elevationM: plumbElev, pipeType: plumbType }),
    [plumbFixtures, plumbLen, plumbElev, plumbType],
  );

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const res = await apiFetch<{ tickets: RepairTicketRecord[] }>(
        `/api/studios/repair/tickets?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setTickets(res.tickets || []);
    } finally {
      setLoadingTickets(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (tab === 'tickets') void loadTickets();
  }, [tab, loadTickets]);

  const saveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTicket(true);
    try {
      await apiFetch('/api/studios/repair/tickets', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          ...ticketDraft,
          diagnosisSummary: aiOutput?.text?.slice(0, 600) || '',
          status: 'diagnostic',
        }),
      });
      setTicketDraft({
        category: ticketDraft.category,
        clientName: '',
        clientPhone: '',
        equipmentLabel: '',
        identifier: '',
        errorCode: '',
        symptoms: '',
        quotedXof: 0,
        guaranteeDays: 30,
        nextMaintenanceDate: '',
      });
      await loadTickets();
    } finally {
      setSavingTicket(false);
    }
  };

  const updateTicketStatus = async (t: RepairTicketRecord, status: RepairTicketRecord['status']) => {
    await apiFetch('/api/studios/repair/tickets', {
      method: 'POST',
      body: JSON.stringify({ organizationId, ...t, status }),
    });
    await loadTickets();
  };

  const deleteTicket = async (id: string) => {
    await apiFetch(`/api/studios/repair/tickets/${encodeURIComponent(id)}?organizationId=${encodeURIComponent(organizationId)}`, {
      method: 'DELETE',
    });
    await loadTickets();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
        {[
          { id: 'kb', label: 'Codes OBD/Erreur & Diag IA', icon: Wrench },
          { id: 'twin3d', label: 'Jumeau 3D Éclaté (0 cr.)', icon: Sparkles },
          { id: 'calcs', label: 'Calculateurs BTU / Solaire / Plomberie (0 cr.)', icon: Calculator },
          { id: 'tickets', label: `Interventions (${tickets.length})`, icon: Calendar },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'twin3d' && <RepairTwin3DPanel />}

      {tab === 'kb' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Ex: P0300, CH05, frigo, EV, pression..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">Tous métiers</option>
                {Object.entries(REPAIR_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {filteredCodes.map((c) => (
                <div key={c.code} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{c.code} · {c.brand}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      c.severity === 'critique'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : c.severity === 'moyenne'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}>
                      {c.severity}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{c.title}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    <strong>Causes :</strong> {c.likelyCauses.join(' · ')}
                  </div>
                  <div className="text-[11px] text-sky-700 dark:text-sky-300">
                    <strong>Contrôles 0 cr. :</strong> {c.firstChecks.join(' → ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <h4 className="font-bold text-slate-900 dark:text-slate-100">Diagnostic IA Guidé (optionnel)</h4>
            <input
              value={equipModel}
              onChange={(e) => setEquipModel(e.target.value)}
              placeholder="Marque / modèle / année (ex: Toyota Corolla 2016, Clim Hisense 1.5CV)"
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <textarea
              rows={4}
              value={symptomInput}
              onChange={(e) => setSymptomInput(e.target.value)}
              placeholder="Décrivez la panne, bruits, voyants, code erreur ou mesures multimètre..."
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={aiBusy || !symptomInput.trim()}
                onClick={() =>
                  void onRunAi({
                    tier: 'tier1',
                    mode: 'text',
                    prompt: `Équipement: ${equipModel || 'Non précisé'}. Symptômes: ${symptomInput}. Donne les 3 causes les plus probables, les tests simples au multimètre/visuels et le devis estimatif.`,
                    systemContext: 'Technicien dépanneur expert multi-métiers (auto, moto, froid/clim, électronique, solaire, plomberie). Réponses sécurisées et économiques.',
                  })
                }
                className="px-2.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Diag Éco ({tier1Cost} cr.)
              </button>
              <button
                type="button"
                disabled={aiBusy || !symptomInput.trim()}
                onClick={() =>
                  void onRunAi({
                    tier: 'tier2',
                    mode: 'text',
                    prompt: `Rapport expert détaillé. Équipement: ${equipModel || 'Non précisé'}. Symptômes: ${symptomInput}. Donne la procédure pas à pas, valeurs de référence, sécurité électrique/fluide, pièces à prévoir et message client WhatsApp.`,
                    systemContext: 'Ingénieur diagnostic terrain senior multi-générations.',
                  })
                }
                className="px-2.5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
              >
                Rapport Expert ({tier2Cost} cr.)
              </button>
            </div>
            {aiError && <div className="text-rose-600">{aiError}</div>}
            {aiOutput && (
              <AiResultPanel
                output={aiOutput}
                onCopy={aiOutput.text ? () => onCopy('rep-ai', aiOutput.text || '') : undefined}
                copied={copiedKey === 'rep-ai'}
                onShare={aiOutput.text && onShareToChat ? () => onShareToChat(aiOutput.text || '') : undefined}
              />
            )}
          </div>
        </div>
      )}

      {tab === 'calcs' && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'ac', label: 'Climatisation (BTU)' },
              { id: 'solar', label: 'Solaire & Onduleur' },
              { id: 'plumbing', label: 'Plomberie & Schéma SVG' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCalcMode(item.id as typeof calcMode)}
                className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                  calcMode === item.id
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-600 dark:border-sky-600'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {calcMode === 'ac' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1"><span>Longueur (m)</span><input type="number" step="0.5" value={acL} onChange={(e) => setAcL(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Largeur (m)</span><input type="number" step="0.5" value={acW} onChange={(e) => setAcW(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Hauteur (m)</span><input type="number" step="0.1" value={acH} onChange={(e) => setAcH(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Occupants</span><input type="number" min={1} value={acOcc} onChange={(e) => setAcOcc(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="col-span-2 space-y-1">
                  <span>Exposition soleil</span>
                  <select value={acSun} onChange={(e) => setAcSun(e.target.value as typeof acSun)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="ombre">Ombre / Étage inférieur</option>
                    <option value="normal">Normal</option>
                    <option value="fort_soleil">Fort soleil / Dernier étage sous tôle</option>
                  </select>
                </label>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-sm font-bold text-sky-700 dark:text-sky-300">
                  Conseillé : {acRes.standardBtu.toLocaleString('fr-FR')} BTU ({acRes.recommendedCv})
                </div>
                <div>Volume : <strong>{acRes.volumeM3} m³</strong> · Puissance brute : {acRes.recommendedBtu.toLocaleString('fr-FR')} BTU · Conso ~{acRes.estimatedWatts} W</div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{acRes.advice}</p>
              </div>
            </div>
          )}

          {calcMode === 'solar' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1"><span>Conso / jour (Wh)</span><input type="number" step="100" value={solDailyWh} onChange={(e) => setSolDailyWh(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Puissance pic (W)</span><input type="number" step="100" value={solPeakW} onChange={(e) => setSolPeakW(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Autonomie (jours)</span><input type="number" min={1} max={3} value={solAutonomy} onChange={(e) => setSolAutonomy(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Heures soleil / j</span><input type="number" step="0.5" min={2.5} max={7} value={solSunH} onChange={(e) => setSolSunH(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="col-span-2 space-y-1">
                  <span>Tension système</span>
                  <select value={solVolt} onChange={(e) => setSolVolt(Number(e.target.value) as 12 | 24 | 48)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value={12}>12 V (petit kit)</option>
                    <option value={24}>24 V (maison / boutique)</option>
                    <option value={48}>48 V (grosse installation)</option>
                  </select>
                </label>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-sm font-bold text-amber-700 dark:text-amber-300">
                  {solRes.panels550wCount}× panneau(x) 550W · Onduleur {solRes.inverterKva} kVA
                </div>
                <div>Besoin ajusté (pertes) : <strong>{solRes.adjustedWh} Wh/j</strong></div>
                <div>Parc batteries ({solVolt}V) : <strong>{solRes.batteryAhNeeded} Ah</strong></div>
                <div>Section câble batterie min : <strong>{solRes.cableSectionMm2} mm²</strong></div>
              </div>
            </div>
          )}

          {calcMode === 'plumbing' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="col-span-2 space-y-1">
                  <span>Type de réseau</span>
                  <select value={plumbType} onChange={(e) => setPlumbType(e.target.value as typeof plumbType)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="pvc_evacuation">PVC Évacuation (eaux usées)</option>
                    <option value="pex_alimentation">PER Alimentation</option>
                    <option value="multicouche">Multicouche</option>
                  </select>
                </label>
                <label className="space-y-1"><span>Points d’eau</span><input type="number" min={1} max={12} value={plumbFixtures} onChange={(e) => setPlumbFixtures(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Longueur (m)</span><input type="number" min={1} value={plumbLen} onChange={(e) => setPlumbLen(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="col-span-2 space-y-1"><span>Hauteur d’élévation (m)</span><input type="number" step="0.5" min={0} value={plumbElev} onChange={(e) => setPlumbElev(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-sm font-bold text-sky-700 dark:text-sky-300">
                  Diamètre conseillé : Ø{plumbRes.recommendedDiameterMm} mm
                </div>
                {plumbRes.slopePercent > 0 && (
                  <div>Pente : <strong>{plumbRes.slopePercent}%</strong> (dénivelé : {plumbRes.dropCm} cm)</div>
                )}
                <ul className="space-y-0.5 text-[11px]">
                  {plumbRes.fittingsList.map((f, i) => (
                    <li key={i}>• {f.qty}× {f.item}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{plumbRes.note}</p>
                <button
                  type="button"
                  onClick={() => {
                    const svg = buildPlumbingHydraulicSvg({
                      title: 'Schéma Plomberie',
                      fixturesCount: plumbFixtures,
                      runLengthM: plumbLen,
                      pipeType: plumbType,
                      plan: plumbRes,
                    });
                    downloadTextFile(`schema-plomberie-${plumbType}.svg`, svg, 'image/svg+xml');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger schéma SVG (0 cr.)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <form onSubmit={saveTicket} className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <h4 className="font-bold text-slate-900 dark:text-slate-100">Nouvelle fiche d’intervention</h4>
            <select value={ticketDraft.category} onChange={(e) => setTicketDraft({ ...ticketDraft, category: e.target.value as RepairCategoryId })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {Object.entries(REPAIR_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input required placeholder="Appareil / véhicule (ex: Toyota Corolla, Frigo LG)" value={ticketDraft.equipmentLabel} onChange={(e) => setTicketDraft({ ...ticketDraft, equipmentLabel: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Client" value={ticketDraft.clientName} onChange={(e) => setTicketDraft({ ...ticketDraft, clientName: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Téléphone" value={ticketDraft.clientPhone} onChange={(e) => setTicketDraft({ ...ticketDraft, clientPhone: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Plaque / N° série" value={ticketDraft.identifier} onChange={(e) => setTicketDraft({ ...ticketDraft, identifier: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Code erreur" value={ticketDraft.errorCode} onChange={(e) => setTicketDraft({ ...ticketDraft, errorCode: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" placeholder="Devis FCFA" value={ticketDraft.quotedXof} onChange={(e) => setTicketDraft({ ...ticketDraft, quotedXof: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" placeholder="Garantie (jours)" value={ticketDraft.guaranteeDays} onChange={(e) => setTicketDraft({ ...ticketDraft, guaranteeDays: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <input type="date" value={ticketDraft.nextMaintenanceDate} onChange={(e) => setTicketDraft({ ...ticketDraft, nextMaintenanceDate: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <textarea rows={2} placeholder="Symptômes constatés" value={ticketDraft.symptoms} onChange={(e) => setTicketDraft({ ...ticketDraft, symptoms: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="submit" disabled={savingTicket} className="w-full px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50">
              {savingTicket ? 'Enregistrement...' : 'Enregistrer la fiche réelle'}
            </button>
          </form>

          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-slate-100">Suivi des réparations</h4>
            {loadingTickets ? (
              <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
            ) : tickets.length === 0 ? (
              <div className="py-8 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                Aucune intervention enregistrée. Créez votre première fiche pour suivre garantie et relances client.
              </div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{t.equipmentLabel}</span>
                    <div className="flex items-center gap-1.5">
                      <select value={t.status} onChange={(e) => void updateTicketStatus(t, e.target.value as RepairTicketRecord['status'])} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]">
                        <option value="diagnostic">Diagnostic</option>
                        <option value="devis_envoye">Devis envoyé</option>
                        <option value="en_reparation">En réparation</option>
                        <option value="termine">Terminé</option>
                      </select>
                      <button type="button" onClick={() => void deleteTicket(t.id)} aria-label="Supprimer fiche" className="p-1 rounded border border-rose-200 text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t.clientName || 'Client'} · {t.errorCode || 'Sans code'} · <strong>{t.quotedXof.toLocaleString('fr-FR')} FCFA</strong> · Garantie {t.guaranteeDays}j
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. MÉDICAL, SANTÉ, CLINIQUES & PHARMACIES
// ============================================================================

const MedicalHealthWorkspace: React.FC<SubWorkspaceProps> = ({
  organizationId,
  tier1Cost,
  tier2Cost,
  aiBusy,
  aiError,
  aiOutput,
  onRunAi,
  onCopy,
  copiedKey,
  onShareToChat,
}) => {
  const [tab, setTab] = useState<'tools' | 'viewer3d' | 'appointments' | 'pharmacy'>('tools');
  const [weightKg, setWeightKg] = useState(70);
  const [heightCm, setHeightCm] = useState(172);
  const [lmpDate, setLmpDate] = useState('');
  const [patientMemoLabel, setPatientMemoLabel] = useState('');
  const [medRows, setMedRows] = useState<Array<{ name: string; morning: string; noon: string; evening: string; night: string }>>([
    { name: '', morning: '1', noon: '', evening: '1', night: '' },
  ]);
  const [aiNoteInput, setAiNoteInput] = useState('');

  // Persisted records (ZERO demo rows)
  const [appointments, setAppointments] = useState<MedicalAppointmentRecord[]>([]);
  const [stock, setStock] = useState<PharmacyStockRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const [apptDraft, setApptDraft] = useState({
    patientLabel: '',
    phone: '',
    service: 'Consultation',
    scheduledAt: '',
    urgency: 'normal' as MedicalAppointmentRecord['urgency'],
    notes: '',
  });
  const [stockDraft, setStockDraft] = useState({
    productName: '',
    batchCode: '',
    quantity: 10,
    minThreshold: 5,
    expiryDate: '',
    unitPriceXof: 0,
  });

  const bmi = useMemo(() => calculateBmi(weightKg, heightCm), [weightKg, heightCm]);
  const milestones = useMemo(() => (lmpDate ? buildPregnancyMilestones(lmpDate) : []), [lmpDate]);

  const loadMedicalData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ appointments: MedicalAppointmentRecord[]; stock: PharmacyStockRecord[] }>(
        `/api/studios/medical/data?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setAppointments(res.appointments || []);
      setStock(res.stock || []);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (tab === 'appointments' || tab === 'pharmacy') void loadMedicalData();
  }, [tab, loadMedicalData]);

  const addAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/studios/medical/appointments', {
      method: 'POST',
      body: JSON.stringify({ organizationId, ...apptDraft, status: 'planifie' }),
    });
    setApptDraft({ patientLabel: '', phone: '', service: 'Consultation', scheduledAt: '', urgency: 'normal', notes: '' });
    await loadMedicalData();
  };

  const addStockItem = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/studios/medical/stock', {
      method: 'POST',
      body: JSON.stringify({ organizationId, ...stockDraft }),
    });
    setStockDraft({ productName: '', batchCode: '', quantity: 10, minThreshold: 5, expiryDate: '', unitPriceXof: 0 });
    await loadMedicalData();
  };

  const todayMs = Date.now();
  const isExpiringSoon = (iso: string) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return !Number.isNaN(t) && t - todayMs <= 60 * 86400_000;
  };

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-[11.5px] text-amber-950 dark:text-amber-100 flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          <strong>Outil d’organisation et de pédagogie :</strong> ne remplace jamais un médecin, une sage-femme ou un pharmacien diplômé. Toute décision diagnostique ou posologie doit être validée par un professionnel de santé.
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
        {[
          { id: 'tools', label: 'Outils Santé & Planning SVG (0 cr.)', icon: HeartPulse },
          { id: 'viewer3d', label: 'Visualiseur 3D Patient (0 cr.)', icon: Sparkles },
          { id: 'appointments', label: `Rendez-vous (${appointments.length})`, icon: Calendar },
          { id: 'pharmacy', label: `Stock Pharmacie (${stock.length})`, icon: Pill },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'viewer3d' && <MedicalTwin3DPanel />}

      {tab === 'tools' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-6 space-y-4">
            {/* BMI */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">Repère IMC (0 cr.)</h4>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1"><span>Poids (kg)</span><input type="number" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="space-y-1"><span>Taille (cm)</span><input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <strong>IMC : {bmi.bmi}</strong> · {bmi.category} — <span className="text-slate-600 dark:text-slate-400">{bmi.note}</span>
              </div>
            </div>

            {/* Pregnancy */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">Jalons suivi grossesse (0 cr.)</h4>
              <label className="block space-y-1">
                <span>Date des dernières règles (DDR)</span>
                <input type="date" value={lmpDate} onChange={(e) => setLmpDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              {milestones.length > 0 && (
                <ul className="space-y-1 text-[11px]">
                  {milestones.map((m) => (
                    <li key={m.label} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <strong className="font-mono">{m.dateIso}</strong> · {m.label} — <span className="text-slate-500">{m.tip}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            {/* Medication schedule SVG */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">Planning visuel de prise (SVG imprimable · 0 cr.)</h4>
              <input value={patientMemoLabel} onChange={(e) => setPatientMemoLabel(e.target.value)} placeholder="Initiales ou nom du patient" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {medRows.map((r, i) => (
                <div key={i} className="grid grid-cols-5 gap-1.5">
                  <input placeholder="Médicament" value={r.name} onChange={(e) => { const c = [...medRows]; c[i].name = e.target.value; setMedRows(c); }} className="col-span-2 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input placeholder="Mat" value={r.morning} onChange={(e) => { const c = [...medRows]; c[i].morning = e.target.value; setMedRows(c); }} className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input placeholder="Mid" value={r.noon} onChange={(e) => { const c = [...medRows]; c[i].noon = e.target.value; setMedRows(c); }} className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input placeholder="Soir" value={r.evening} onChange={(e) => { const c = [...medRows]; c[i].evening = e.target.value; setMedRows(c); }} className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setMedRows([...medRows, { name: '', morning: '', noon: '', evening: '', night: '' }])} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">+ Ligne</button>
                <button
                  type="button"
                  onClick={() => {
                    const clean = medRows.filter((r) => r.name.trim());
                    if (clean.length === 0) return;
                    const svg = buildMedicationScheduleSvg({ patientLabel: patientMemoLabel, items: clean });
                    downloadTextFile('planning-prise-patient.svg', svg, 'image/svg+xml');
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger SVG
                </button>
              </div>
            </div>

            {/* Optional AI vulgarization / summary */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">Synthèse / Vulgarisation IA (optionnelle)</h4>
              <textarea rows={3} value={aiNoteInput} onChange={(e) => setAiNoteInput(e.target.value)} placeholder="Collez une note de suivi anonymisée ou des termes à expliquer simplement au patient..." className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={aiBusy || !aiNoteInput.trim()}
                  onClick={() =>
                    void onRunAi({
                      tier: 'tier1',
                      mode: 'text',
                      prompt: `Explique en langage clair et rassurant (sans poser de diagnostic ni prescrire) : ${aiNoteInput}`,
                      systemContext: 'Assistant pédagogique santé. Toujours rappeler de consulter le médecin/pharmacien.',
                    })
                  }
                  className="px-2.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Vulgarisation Éco ({tier1Cost} cr.)
                </button>
                <button
                  type="button"
                  disabled={aiBusy || !aiNoteInput.trim()}
                  onClick={() =>
                    void onRunAi({
                      tier: 'tier2',
                      mode: 'text',
                      prompt: `Structure ce compte-rendu administratif (Motif, Points clés, Questions à poser au médecin, Suivi conseillé) sans jamais diagnostiquer ni modifier une ordonnance : ${aiNoteInput}`,
                      systemContext: 'Secrétaire médicale IA rigoureuse. Confidentialité et sécurité.',
                    })
                  }
                  className="px-2.5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                >
                  Compte-rendu ({tier2Cost} cr.)
                </button>
              </div>
              {aiError && <div className="text-rose-600">{aiError}</div>}
              {aiOutput && (
                <AiResultPanel
                  output={aiOutput}
                  onCopy={aiOutput.text ? () => onCopy('med-ai', aiOutput.text || '') : undefined}
                  copied={copiedKey === 'med-ai'}
                  onShare={aiOutput.text && onShareToChat ? () => onShareToChat(aiOutput.text || '') : undefined}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'appointments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <form onSubmit={addAppointment} className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <h4 className="font-bold">Nouveau rendez-vous</h4>
            <input required placeholder="Initiales ou nom patient" value={apptDraft.patientLabel} onChange={(e) => setApptDraft({ ...apptDraft, patientLabel: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input placeholder="Téléphone" value={apptDraft.phone} onChange={(e) => setApptDraft({ ...apptDraft, phone: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-2">
              <select value={apptDraft.service} onChange={(e) => setApptDraft({ ...apptDraft, service: e.target.value })} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>Consultation</option><option>Maternité</option><option>Dentaire</option><option>Kiné</option><option>Labo</option><option>Optique</option>
              </select>
              <select value={apptDraft.urgency} onChange={(e) => setApptDraft({ ...apptDraft, urgency: e.target.value as MedicalAppointmentRecord['urgency'] })} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="normal">Normal</option><option value="prioritaire">Prioritaire</option><option value="urgent">Urgent</option>
              </select>
            </div>
            <input type="datetime-local" value={apptDraft.scheduledAt} onChange={(e) => setApptDraft({ ...apptDraft, scheduledAt: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="submit" className="w-full px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">Enregistrer RDV</button>
          </form>
          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <h4 className="font-bold">Agenda cabinet</h4>
            {loading ? (
              <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
            ) : appointments.length === 0 ? (
              <div className="py-8 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                Aucun rendez-vous enregistré.
              </div>
            ) : (
              appointments.map((a) => (
                <div key={a.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{a.patientLabel} · {a.service}</div>
                    <div className="text-[11px] text-slate-500">{a.scheduledAt || 'Horaire à préciser'} · {a.urgency}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/studios/medical/appointments/${encodeURIComponent(a.id)}?organizationId=${encodeURIComponent(organizationId)}`, { method: 'DELETE' });
                      await loadMedicalData();
                    }}
                    aria-label="Supprimer RDV"
                    className="p-1.5 rounded border border-rose-200 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'pharmacy' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <form onSubmit={addStockItem} className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <h4 className="font-bold">Ajouter un lot pharmacie</h4>
            <input required placeholder="Nom produit / DCI" value={stockDraft.productName} onChange={(e) => setStockDraft({ ...stockDraft, productName: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="N° Lot" value={stockDraft.batchCode} onChange={(e) => setStockDraft({ ...stockDraft, batchCode: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="date" value={stockDraft.expiryDate} onChange={(e) => setStockDraft({ ...stockDraft, expiryDate: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" placeholder="Quantité" value={stockDraft.quantity} onChange={(e) => setStockDraft({ ...stockDraft, quantity: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" placeholder="Seuil alerte" value={stockDraft.minThreshold} onChange={(e) => setStockDraft({ ...stockDraft, minThreshold: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <input type="number" placeholder="Prix unitaire FCFA" value={stockDraft.unitPriceXof} onChange={(e) => setStockDraft({ ...stockDraft, unitPriceXof: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="submit" className="w-full px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">Enregistrer au stock</button>
          </form>
          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <h4 className="font-bold">Stock & alertes péremption (60j)</h4>
            {loading ? (
              <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
            ) : stock.length === 0 ? (
              <div className="py-8 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                Aucun produit enregistré dans le stock pharmacie.
              </div>
            ) : (
              stock.map((item) => {
                const low = item.quantity <= item.minThreshold;
                const exp = isExpiringSoon(item.expiryDate);
                return (
                  <div key={item.id} className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
                    low || exp ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/30' : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                  }`}>
                    <div>
                      <div className="font-semibold flex items-center gap-1.5">
                        {(low || exp) && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                        {item.productName} {item.batchCode ? `(${item.batchCode})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        Qté : <strong>{item.quantity}</strong> (seuil {item.minThreshold}) · Exp. {item.expiryDate || '—'} · {item.unitPriceXof.toLocaleString('fr-FR')} FCFA
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/studios/medical/stock/${encodeURIComponent(item.id)}?organizationId=${encodeURIComponent(organizationId)}`, { method: 'DELETE' });
                        await loadMedicalData();
                      }}
                      aria-label="Supprimer produit"
                      className="p-1.5 rounded border border-rose-200 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const AiResultPanel: React.FC<{
  output: NonNullable<SubWorkspaceProps['aiOutput']>;
  onCopy?: () => void;
  copied?: boolean;
  onShare?: () => void;
}> = ({ output, onCopy, copied, onShare }) => (
  <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/25 space-y-2 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-semibold text-sky-800 dark:text-sky-300">
      <span>
        {output.cached ? 'Cache intelligent · 0 crédit débité' : `Crédits débités : ${output.creditsCharged ?? 0}`}
      </span>
      <div className="flex gap-1.5">
        {onCopy && (
          <button type="button" onClick={onCopy} className="px-2 py-0.5 rounded border border-sky-300 dark:border-sky-700 inline-flex items-center gap-1 cursor-pointer">
            {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />} Copier
          </button>
        )}
        {onShare && (
          <button type="button" onClick={onShare} className="px-2 py-0.5 rounded bg-sky-600 text-white inline-flex items-center gap-1 cursor-pointer">
            <Send className="w-3 h-3" /> Chat
          </button>
        )}
      </div>
    </div>
    {output.notice && <div className="text-[11px] text-amber-700 dark:text-amber-300">{output.notice}</div>}
    {output.imageDataUrl && <img src={output.imageDataUrl} alt="Rendu IA" className="w-full rounded-lg border border-slate-200 dark:border-slate-700" />}
    {output.text && <div className="whitespace-pre-line text-slate-800 dark:text-slate-200 leading-relaxed">{output.text}</div>}
  </div>
);
