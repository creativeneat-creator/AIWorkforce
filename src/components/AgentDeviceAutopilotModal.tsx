import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FolderLock,
  Laptop,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Timer,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import QRCode from 'qrcode';
import type {
  AgentDevicePermissionItem,
  AgentRecord,
  CompanionDevice,
  DetectedSoftwareItem,
  DeviceAutonomyMode,
  DeviceAutopilotAnalysisPayload,
  DeviceDelegationScope,
  DeviceDryRunResult,
  RuntimePlatform,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';

interface AgentDeviceAutopilotModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  agents: AgentRecord[];
  initialAgentId?: string | null;
  onConnectionSuccess?: (device: CompanionDevice) => void;
  onOpenAgentDesk?: (agentId: string) => void;
}

function detectBrowserPlatform(): { platform: RuntimePlatform; defaultName: string; osVersion: string } {
  if (typeof navigator === 'undefined') {
    return { platform: 'windows', defaultName: 'Mon PC Windows', osVersion: 'Windows 11' };
  }
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) {
    return { platform: 'android', defaultName: 'Mon Téléphone Android', osVersion: 'Android' };
  }
  if (/iphone|ipod/i.test(ua)) {
    return { platform: 'ios', defaultName: 'Mon iPhone', osVersion: 'iOS' };
  }
  if (/ipad/i.test(ua)) {
    return { platform: 'tablet', defaultName: 'Mon iPad', osVersion: 'iPadOS' };
  }
  if (/mac/i.test(ua)) {
    return { platform: 'macos', defaultName: 'Mon Mac', osVersion: 'macOS' };
  }
  if (/linux/i.test(ua)) {
    return { platform: 'linux', defaultName: 'Mon Poste Linux', osVersion: 'Linux' };
  }
  return { platform: 'windows', defaultName: 'Mon PC Windows', osVersion: 'Windows 10/11' };
}

function renderDeterministicMatrixSvg(seed: string) {
  const cells: boolean[] = [];
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const size = 15;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 4 && c < 4;
      const inTopRight = r < 4 && c >= size - 4;
      const inBottomLeft = r >= size - 4 && c < 4;
      if (inTopLeft || inTopRight || inBottomLeft) {
        const border =
          (inTopLeft && (r === 0 || r === 3 || c === 0 || c === 3 || (r === 1 && c === 1) || (r === 2 && c === 2))) ||
          (inTopRight && (r === 0 || r === 3 || c === size - 4 || c === size - 1)) ||
          (inBottomLeft && (r === size - 4 || r === size - 1 || c === 0 || c === 3));
        cells.push(border);
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        cells.push((hash & 1) === 1);
      }
    }
  }
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-24 h-24 rounded-lg bg-white p-1.5 border border-slate-200 shrink-0"
      aria-label="QR Code d’appairage appareil"
    >
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={idx % size}
            y={Math.floor(idx / size)}
            width={1}
            height={1}
            fill="#0f172a"
          />
        ) : null,
      )}
    </svg>
  );
}

const LAYER_LABELS: Record<string, string> = {
  native_api: 'API Native',
  extension: 'Extension',
  gui_automation: 'Pilotage UI',
  controlled_script: 'Script Contrôlé',
};

export const AgentDeviceAutopilotModal: React.FC<AgentDeviceAutopilotModalProps> = ({
  isOpen,
  onClose,
  organizationId,
  agents,
  initialAgentId,
  onConnectionSuccess,
  onOpenAgentDesk,
}) => {
  const detectedDefaults = useMemo(() => detectBrowserPlatform(), []);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    initialAgentId || agents[0]?.id || '',
  );
  const [platform, setPlatform] = useState<RuntimePlatform>(detectedDefaults.platform);
  const [deviceName, setDeviceName] = useState<string>(detectedDefaults.defaultName);
  const [osVersion, setOsVersion] = useState<string>(detectedDefaults.osVersion);

  const [pairingInfo, setPairingInfo] = useState<{
    pairToken: string;
    signature?: string;
    companionDownloadUrl: string;
    deepLinkUri: string;
    expiresAt: string;
  } | null>(null);
  const [companionLiveReceived, setCompanionLiveReceived] = useState(false);
  const [copiedCommand, setCopiedCommand] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 2: Inventory & selected apps
  const [analysis, setAnalysis] = useState<DeviceAutopilotAnalysisPayload | null>(null);
  const [inventory, setInventory] = useState<DetectedSoftwareItem[]>([]);
  const [selectedApps, setSelectedApps] = useState<string[]>([]);
  const [appSearch, setAppSearch] = useState('');
  const [customAppName, setCustomAppName] = useState('');

  // Step 3: Folders, Permissions & Absence Mode
  const [allowedFolders, setAllowedFolders] = useState<string[]>([]);
  const [newFolderInput, setNewFolderInput] = useState('');
  const [permissions, setPermissions] = useState<AgentDevicePermissionItem[]>([]);
  const [autonomyMode, setAutonomyMode] = useState<DeviceAutonomyMode>('assistant');
  const [delegationScope, setDelegationScope] = useState<DeviceDelegationScope>('selected_apps');
  const [durationMinutes, setDurationMinutes] = useState<number>(240); // 4h default

  // Step 4: Dry run & created device
  const [dryRun, setDryRun] = useState<DeviceDryRunResult | null>(null);
  const [createdDevice, setCreatedDevice] = useState<CompanionDevice | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const d = detectBrowserPlatform();
    setStep(1);
    setSelectedAgentId(initialAgentId || agents[0]?.id || '');
    setPlatform(d.platform);
    setDeviceName(d.defaultName);
    setOsVersion(d.osVersion);
    setPairingInfo(null);
    setCompanionLiveReceived(false);
    setCopiedCommand(false);
    setQrDataUrl(null);
    setError(null);
    setAnalysis(null);
    setInventory([]);
    setSelectedApps([]);
    setAppSearch('');
    setCustomAppName('');
    setAllowedFolders([]);
    setNewFolderInput('');
    setPermissions([]);
    setAutonomyMode('assistant');
    setDelegationScope('selected_apps');
    setDurationMinutes(240);
    setDryRun(null);
    setCreatedDevice(null);
  }, [isOpen, initialAgentId]);

  useEffect(() => {
    if (!pairingInfo?.deepLinkUri) {
      setQrDataUrl(null);
      return;
    }
    let isCurrent = true;
    QRCode.toDataURL(pairingInfo.deepLinkUri, {
      margin: 1,
      width: 140,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (isCurrent) setQrDataUrl(url);
      })
      .catch(() => {
        if (isCurrent) setQrDataUrl(null);
      });
    return () => {
      isCurrent = false;
    };
  }, [pairingInfo?.deepLinkUri]);

  // Poll companion pairing status when a pairing session is active in Step 1
  useEffect(() => {
    if (!isOpen || !pairingInfo?.pairToken || companionLiveReceived || step !== 1) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{
          ok: boolean;
          completed: boolean;
          expired?: boolean;
          liveScanResult?: {
            deviceName: string;
            platform: RuntimePlatform;
            osVersion: string;
            detectedSoftware: DetectedSoftwareItem[];
          };
        }>(`/api/devices/autopilot/pair/status?pairToken=${encodeURIComponent(pairingInfo.pairToken)}`, {
          skipConfirm: true,
        });
        if (!active) return;
        if (res.completed && res.liveScanResult) {
          setCompanionLiveReceived(true);
          setDeviceName(res.liveScanResult.deviceName);
          setPlatform(res.liveScanResult.platform);
          setOsVersion(res.liveScanResult.osVersion);
          await runAnalyze(pairingInfo.pairToken, res.liveScanResult.deviceName, res.liveScanResult.platform, res.liveScanResult.osVersion);
        }
      } catch {
        // silent poll retry
      }
    }, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isOpen, pairingInfo?.pairToken, companionLiveReceived, step]);

  if (!isOpen) return null;

  const selectedAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  async function handleGeneratePairing() {
    setError(null);
    setIsBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        pairToken: string;
        signature?: string;
        companionDownloadUrl: string;
        deepLinkUri: string;
        expiresAt: string;
      }>('/api/devices/autopilot/pair/create', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId,
          agentId: selectedAgentId || undefined,
          platform,
          deviceName: deviceName.trim() || `Mon appareil ${platform}`,
        }),
      });
      setPairingInfo({
        pairToken: res.pairToken,
        signature: res.signature,
        companionDownloadUrl: res.companionDownloadUrl,
        deepLinkUri: res.deepLinkUri,
        expiresAt: res.expiresAt,
      });
      setCompanionLiveReceived(false);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de générer le code d’appairage.');
    } finally {
      setIsBusy(false);
    }
  }

  async function runAnalyze(
    overridePairToken?: string,
    overrideName?: string,
    overridePlatform?: RuntimePlatform,
    overrideOsVersion?: string,
  ) {
    setError(null);
    setIsBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; payload: DeviceAutopilotAnalysisPayload }>(
        '/api/devices/autopilot/analyze',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            agentId: selectedAgentId || undefined,
            deviceName: (overrideName || deviceName).trim(),
            platform: overridePlatform || platform,
            osVersion: (overrideOsVersion || osVersion).trim(),
            pairToken: overridePairToken || pairingInfo?.pairToken || undefined,
          }),
        },
      );
      if (res.ok && res.payload) {
        setAnalysis(res.payload);
        setInventory(res.payload.detectedSoftware);
        setSelectedApps(res.payload.recommendedAppNames);
        setAllowedFolders(res.payload.recommendedFolders);
        setPermissions(res.payload.permissionsMatrix);
        setAutonomyMode(res.payload.recommendedAutonomyMode || 'assistant');
        setStep(2);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’analyse de l’appareil.');
    } finally {
      setIsBusy(false);
    }
  }

  function toggleAppSelection(name: string) {
    setSelectedApps((prev) =>
      prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name],
    );
  }

  function handleAddCustomApp() {
    const clean = customAppName.trim();
    if (!clean) return;
    if (!inventory.some((i) => i.name.toLowerCase() === clean.toLowerCase())) {
      setInventory((prev) => [
        {
          id: `custom-${Date.now()}`,
          name: clean,
          category: 'Programme personnalisé',
          version: 'Ajout manuel',
          layerSupported: 'gui_automation',
          supportsFullWorkflow: true,
        },
        ...prev,
      ]);
    }
    if (!selectedApps.includes(clean)) {
      setSelectedApps((prev) => [clean, ...prev]);
    }
    setCustomAppName('');
  }

  function handleAddFolder() {
    const clean = newFolderInput.trim();
    if (!clean) return;
    if (!allowedFolders.includes(clean)) {
      setAllowedFolders((prev) => [...prev, clean]);
    }
    setNewFolderInput('');
  }

  function togglePermission(id: string) {
    setPermissions((prev) =>
      prev.map((p) => {
        if (p.id === id && p.category !== 'forbidden') {
          return { ...p, granted: !p.granted };
        }
        return p;
      }),
    );
  }

  async function handleTriggerDryRun() {
    if (!analysis) return;
    setError(null);
    setIsBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; dryRun: DeviceDryRunResult }>(
        '/api/devices/autopilot/dry-run',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            deviceName: analysis.deviceName,
            platform: analysis.platform,
            scanSource: analysis.scanSource,
            selectedApps,
            allowedFolders,
            autonomyMode,
            delegationScope,
            durationMinutes: durationMinutes > 0 ? durationMinutes : null,
            agentName: selectedAgent?.name || 'Agent IA',
          }),
        },
      );
      if (res.ok && res.dryRun) {
        setDryRun(res.dryRun);
        setStep(4);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du test à blanc sur l’appareil.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleConfirmActivation() {
    if (!analysis || !dryRun) return;
    const modeDesc =
      autonomyMode === 'absence_delegation'
        ? `Mode Absence · Délégation Autonome (${
            durationMinutes > 0
              ? durationMinutes >= 60
                ? `${durationMinutes / 60}h`
                : `${durationMinutes} min`
              : 'jusqu’à révocation'
          })`
        : autonomyMode === 'semi_autonomous'
          ? 'Semi-Autonome'
          : 'Assistant (validation pas à pas)';

    await confirmAndRunAction(
      {
        title: `Lier « ${analysis.deviceName} » à ${selectedAgent?.name || 'l’agent'}`,
        description: `Confirmez l’accès aux ${selectedApps.length} programme(s) sélectionnés en ${modeDesc}. Des sauvegardes automatiques (snapshots) et le bouton rouge « Couper la liaison » restent actifs en permanence.`,
        confirmLabel: 'Activer la liaison appareil',
        successMessage: `Appareil « ${analysis.deviceName} » lié avec succès !`,
      },
      async () => {
        setIsBusy(true);
        setError(null);
        try {
          const res = await apiFetch<{
            ok: boolean;
            device: CompanionDevice;
            message: string;
          }>('/api/devices/autopilot/connect', {
            method: 'POST',
            skipConfirm: true,
            body: JSON.stringify({
              organizationId,
              agentId: selectedAgentId || null,
              deviceName: analysis.deviceName,
              platform: analysis.platform,
              osVersion: analysis.osVersion,
              scanSource: analysis.scanSource,
              pairToken: pairingInfo?.pairToken || undefined,
              selectedApps,
              detectedSoftware: inventory,
              allowedFolders,
              permissionsMatrix: permissions,
              autonomyMode,
              delegationScope,
              durationMinutes: durationMinutes > 0 ? durationMinutes : null,
            }),
          });
          if (res.ok && res.device) {
            setCreatedDevice(res.device);
            onConnectionSuccess?.(res.device);
          } else {
            throw new Error('Impossible d’activer la liaison appareil.');
          }
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Erreur lors de la validation finale.');
          throw err;
        } finally {
          setIsBusy(false);
        }
      },
    );
  }

  const filteredInventory = inventory.filter((item) => {
    const q = appSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const liveSynthesis = analysis
    ? `Votre agent ${selectedAgent?.name || 'IA'} (${selectedAgent?.roleTitle || 'Employé'}) interviendra sur « ${analysis.deviceName} » uniquement dans : ${
        selectedApps.length > 0 ? selectedApps.slice(0, 4).join(', ') + (selectedApps.length > 4 ? ` (+${selectedApps.length - 4})` : '') : 'aucun programme sélectionné'
      }, dans le périmètre « ${allowedFolders.join(', ') || 'Documents/AIWorkforce'} ». Il n’aura JAMAIS accès à vos mots de passe, comptes bancaires ou suppressions définitives.`
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                Lier un PC ou Téléphone · Passeport & Mode Absence
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                  Compagnon Appareil
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scannez les programmes installés, choisissez vos logiciels de travail et déléguez même pendant vos absences.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium bg-white dark:bg-slate-900">
          {[
            { num: 1, label: '1. Appareil & Agent' },
            { num: 2, label: '2. Apps Détectées' },
            { num: 3, label: '3. Passeport & Absence' },
            { num: 4, label: '4. Test & Activation' },
          ].map((s) => (
            <div
              key={s.num}
              className={`py-2.5 px-3 text-center border-r last:border-r-0 border-slate-100 dark:border-slate-800 ${
                step === s.num
                  ? 'bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 font-semibold border-b-2 border-b-sky-500'
                  : step > s.num
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {step > s.num ? `✓ ${s.label.split('. ')[1]}` : s.label}
            </div>
          ))}
        </div>

        <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto thin-h-scrollbar">
          {error && (
            <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* ================= STEP 1 ================= */}
          {step === 1 && (
            <div className="space-y-5">
              {/* Agent Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Quel employé IA souhaitez-vous lier à cet appareil ? ({agents.length})
                </label>
                {agents.length === 0 ? (
                  <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
                    Aucun agent encore recruté : l’appareil sera enregistré pour votre organisation et prêt dès votre prochain recrutement.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-44 overflow-y-auto pr-1">
                    {agents.map((agent) => {
                      const isPicked = selectedAgentId === agent.id;
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          onClick={() => setSelectedAgentId(agent.id)}
                          className={`p-2.5 rounded-xl border text-left flex items-center gap-3 transition-all ${
                            isPicked
                              ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-950/40 ring-1 ring-sky-500'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-sky-600 shrink-0">
                            {agent.avatarConfig?.imageUrl ? (
                              <img
                                src={agent.avatarConfig.imageUrl}
                                alt=""
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              agent.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-xs text-slate-900 dark:text-slate-100 truncate">
                              {agent.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {agent.roleTitle || agent.department}
                            </div>
                          </div>
                          {isPicked && <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Device Target */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Type d’appareil
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => {
                      const p = e.target.value as RuntimePlatform;
                      setPlatform(p);
                      if (p === 'android') setDeviceName('Mon Téléphone Android');
                      else if (p === 'ios') setDeviceName('Mon iPhone');
                      else if (p === 'macos') setDeviceName('Mon Mac');
                      else if (p === 'linux') setDeviceName('Mon Poste Linux');
                      else if (p === 'tablet') setDeviceName('Ma Tablette');
                      else setDeviceName('Mon PC Windows');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="windows">PC Windows</option>
                    <option value="macos">Mac (macOS)</option>
                    <option value="linux">PC Linux</option>
                    <option value="android">Téléphone Android</option>
                    <option value="ios">iPhone (iOS)</option>
                    <option value="tablet">iPad / Tablette</option>
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Nom de l’appareil
                  </label>
                  <input
                    type="text"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                    placeholder="Ex. : MacBook Pro Bureau ou Pixel Personnel"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>

              {/* Live Companion Pairing Box */}
              <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/25 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    {platform === 'android' || platform === 'ios' || platform === 'tablet' ? (
                      <Smartphone className="w-4 h-4 text-sky-600" />
                    ) : (
                      <QrCode className="w-4 h-4 text-sky-600" />
                    )}
                    Pont Compagnon (Scan réel des programmes de cet appareil)
                  </div>
                  {!pairingInfo && (
                    <button
                      type="button"
                      onClick={handleGeneratePairing}
                      disabled={isBusy}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Générer le Compagnon / QR Code
                    </button>
                  )}
                </div>

                {!pairingInfo ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Pour un <strong>scan réel des logiciels installés</strong> sur votre PC (Windows/Mac/Linux) ou téléphone, générez le pont Compagnon ci-dessus. Vous pouvez aussi lancer directement l’analyse guidée ci-dessous pour configurer votre Passeport sans attendre.
                  </p>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-4 items-start pt-1">
                    <div className="flex flex-col items-center gap-1.5 shrink-0">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="QR Code d’appairage appareil certifié"
                          className="w-28 h-28 rounded-lg bg-white p-1 border border-slate-200 shrink-0 shadow-xs"
                        />
                      ) : (
                        renderDeterministicMatrixSvg(pairingInfo.deepLinkUri)
                      )}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold border border-emerald-200 dark:border-emerald-800">
                        <ShieldCheck className="w-3 h-3" /> HMAC SHA-256
                      </span>
                    </div>
                    <div className="flex-1 space-y-2 text-[11px]">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {platform === 'windows' || platform === 'macos' || platform === 'linux'
                          ? 'Exécutez le Compagnon sur votre ordinateur :'
                          : platform === 'android'
                            ? 'Appairez l’application Compagnon Android :'
                            : 'Appairez votre iPhone / iPad via Raccourcis :'}
                      </div>
                      {(platform === 'windows' || platform === 'macos' || platform === 'linux') ? (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={pairingInfo.companionDownloadUrl}
                              download="aiworkforce-companion.mjs"
                              className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Télécharger aiworkforce-companion.mjs
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText('node aiworkforce-companion.mjs');
                                setCopiedCommand(true);
                                setTimeout(() => setCopiedCommand(false), 2000);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1"
                            >
                              {copiedCommand ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              node aiworkforce-companion.mjs
                            </button>
                          </div>
                          <p className="text-slate-500 dark:text-slate-400">
                            Dès que le script démarre (Node 18+), cette fenêtre détecte automatiquement vos logiciels et passe à l’étape suivante.
                          </p>
                        </>
                      ) : (
                        <p className="text-slate-600 dark:text-slate-300">
                          Jeton d’appairage : <code className="font-mono font-bold">{pairingInfo.pairToken}</code> · Scannez le QR code ou lancez l’analyse guidée ci-dessous pour configurer vos applications mobiles et Raccourcis.
                        </p>
                      )}
                      <div className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-medium">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        En attente du signal compagnon...
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => void runAnalyze()}
                  disabled={isBusy}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2 disabled:opacity-50"
                >
                  {isBusy ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Analyse de l’appareil...
                    </>
                  ) : (
                    <>
                      <Search className="w-3.5 h-3.5" />
                      Analyser les logiciels & créer le Passeport
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 2 : DETECTED APPS & SELECTION ================= */}
          {step === 2 && analysis && (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  analysis.scanSource === 'live_companion'
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/25 text-sky-900 dark:text-sky-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    {analysis.scanSource === 'live_companion'
                      ? `Scan réel reçu depuis « ${analysis.deviceName} » (${inventory.length} programmes trouvés)`
                      : `Inventaire prêt pour « ${analysis.deviceName} » (${inventory.length} programmes compatibles)`}
                  </div>
                  <p className="text-[11px] opacity-90">{analysis.osSupportNote}</p>
                </div>
              </div>

              {/* Search & Custom Add */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Filtrer vos logiciels / applications..."
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customAppName}
                    onChange={(e) => setCustomAppName(e.target.value)}
                    placeholder="Ajouter un programme (ex. Sage)"
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomApp}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">{selectedApps.length}</strong> logiciel(s) autorisé(s) pour {selectedAgent?.name || 'l’agent'} (tous les autres resteront verrouillés)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedApps(analysis.recommendedAppNames)}
                  className="text-sky-600 hover:underline font-medium"
                >
                  Recommandation du poste
                </button>
              </div>

              {/* App Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {filteredInventory.map((app) => {
                  const picked = selectedApps.includes(app.name);
                  return (
                    <button
                      key={`${app.name}-${app.id || ''}`}
                      type="button"
                      onClick={() => toggleAppSelection(app.name)}
                      className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors text-xs ${
                        picked
                          ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {app.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {app.category} · {LAYER_LABELS[app.layerSupported] || app.layerSupported}
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                          picked
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {picked && '✓'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700"
                >
                  Retour appareil
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  disabled={selectedApps.length === 0}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white flex items-center gap-2"
                >
                  Configurer le Passeport & Mode Absence
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 3 : PASSPORT, FOLDERS & ABSENCE DELEGATION ================= */}
          {step === 3 && analysis && (
            <div className="space-y-5">
              {/* Role Synthesis */}
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 flex items-start gap-3 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Synthèse du Passeport d’Autorisations Appareil
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    « {liveSynthesis} »
                  </p>
                </div>
              </div>

              {/* Autonomy & Absence Mode Selector */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Niveau d’autonomie & Délégation quand vous êtes occupé ou absent :
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'assistant' as const,
                      badge: 'Recommandé',
                      title: 'Assistant Encadré',
                      desc: 'L’agent prépare tout et vous demande un clic de validation avant exécution locale.',
                      icon: ShieldCheck,
                      color: 'text-sky-600',
                    },
                    {
                      id: 'semi_autonomous' as const,
                      badge: 'Équilibré',
                      title: 'Semi-Autonome',
                      desc: 'Exécution directe dans vos logiciels cochés ; validation requise sur actions sensibles.',
                      icon: Zap,
                      color: 'text-amber-600',
                    },
                    {
                      id: 'absence_delegation' as const,
                      badge: 'Mode Absence',
                      title: 'Délégation Temporaire',
                      desc: 'Vous êtes occupé ? Donnez carte blanche à l’agent avec minuteur, snapshots & révocation au retour.',
                      icon: Timer,
                      color: 'text-emerald-600',
                    },
                  ].map((m) => {
                    const picked = autonomyMode === m.id;
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setAutonomyMode(m.id)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          picked
                            ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 ring-1 ring-sky-500'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Icon className={`w-4 h-4 ${m.color}`} />
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {m.badge}
                          </span>
                        </div>
                        <div className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                          {m.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">{m.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Absence Delegation Mandate Configuration */}
                {autonomyMode === 'absence_delegation' && (
                  <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25 space-y-3 text-xs">
                    <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-600" />
                      Configuration du Mandat d’Absence (Révocable à tout instant)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Périmètre pendant votre absence
                        </label>
                        <select
                          value={delegationScope}
                          onChange={(e) => setDelegationScope(e.target.value as DeviceDelegationScope)}
                          className="w-full px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-950 text-xs"
                        >
                          <option value="selected_apps">
                            Carte blanche sur les {selectedApps.length} logiciel(s) choisis
                          </option>
                          <option value="full_workspace">
                            Délégation complète sur l’espace de travail (toutes tâches A à Z)
                          </option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Minuteur d’expiration automatique
                        </label>
                        <select
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-950 text-xs"
                        >
                          <option value={60}>1 heure (expiration auto)</option>
                          <option value={120}>2 heures (expiration auto)</option>
                          <option value={240}>4 heures (recommandé)</option>
                          <option value={480}>8 heures (journée de travail)</option>
                          <option value={1440}>24 heures</option>
                          <option value={0}>Jusqu’à ma révocation manuelle au retour</option>
                        </select>
                      </div>
                    </div>
                    <div className="text-[11px] text-amber-900/90 dark:text-amber-300">
                      Protections actives : <strong>sauvegarde préalable (snapshots)</strong> avant toute modification, <strong>journal complet des actions</strong>, arrêt d’urgence clavier (<strong>Échap x3</strong>), et <strong>bouton rouge « Couper / Révoquer »</strong> accessible même depuis votre téléphone.
                    </div>
                  </div>
                )}
              </div>

              {/* Allowed Folders */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <FolderLock className="w-3.5 h-3.5 text-sky-600" />
                  Dossiers autorisés (Confinement strict sur l’appareil)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {allowedFolders.map((folder) => (
                    <span
                      key={folder}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-800 dark:text-slate-200"
                    >
                      {folder}
                      <button
                        type="button"
                        onClick={() => setAllowedFolders((prev) => prev.filter((f) => f !== folder))}
                        className="text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFolderInput}
                    onChange={(e) => setNewFolderInput(e.target.value)}
                    placeholder="Ex. : Documents/Clients_2026"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddFolder}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    + Dossier
                  </button>
                </div>
              </div>

              {/* Permissions Matrix */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-sky-600" />
                  Matrice des permissions & Garde-fous stricts
                </div>
                {permissions
                  .filter((p) => p.category !== 'forbidden')
                  .map((perm) => (
                    <div
                      key={perm.id}
                      onClick={() => togglePermission(perm.id)}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer flex items-center justify-between gap-3 text-xs hover:border-slate-300"
                    >
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          {perm.label}
                          {perm.isSensitive && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold">
                              Sensible
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">{perm.description}</div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                          perm.granted
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {perm.granted && '✓'}
                      </div>
                    </div>
                  ))}

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-red-500" />
                    Garde-fous verrouillés (Toujours interdits)
                  </div>
                  {permissions
                    .filter((p) => p.category === 'forbidden')
                    .map((f) => (
                      <div key={f.id} className="text-[11px] text-slate-600 dark:text-slate-400 flex gap-1.5">
                        <span className="text-red-500 font-bold">✕</span>
                        <span>
                          <strong className="text-slate-800 dark:text-slate-200">{f.label} :</strong>{' '}
                          {f.description}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700"
                >
                  Modifier les logiciels
                </button>
                <button
                  type="button"
                  onClick={handleTriggerDryRun}
                  disabled={isBusy}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2"
                >
                  {isBusy ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Test à blanc en cours...
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5" />
                      Lancer le test à blanc
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 4 : DRY RUN & ACTIVATION ================= */}
          {step === 4 && analysis && dryRun && (
            <div className="space-y-5">
              {createdDevice ? (
                <div className="p-6 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 flex items-center justify-center mx-auto text-xl">
                    ✓
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      Appareil relié et prêt à travailler !
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                      <strong>{selectedAgent?.name || 'L’agent'}</strong> dispose désormais de son Passeport sur « {createdDevice.deviceName} » ({selectedApps.length} programme(s) autorisés).
                    </p>
                  </div>

                  {/* Initial Snapshot & DVR Timeline Preview */}
                  {createdDevice.actionTimeline && createdDevice.actionTimeline.length > 0 && (
                    <div className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                      <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5 text-sky-600" />
                          Journal & Snapshots de sécurité ({createdDevice.actionTimeline.length})
                        </span>
                        <span className="text-[10px] font-mono text-emerald-600">Snapshots actifs</span>
                      </div>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {createdDevice.actionTimeline.map((item) => (
                          <div
                            key={item.id}
                            className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 text-[11px] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {item.softwareName} :
                              </span>{' '}
                              <span className="text-slate-600 dark:text-slate-400">
                                {item.actionSummary}
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                              Sauvegardé
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {onOpenAgentDesk && selectedAgentId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAgentDesk(selectedAgentId);
                        }}
                        className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2"
                      >
                        <Bot className="w-4 h-4" />
                        Ouvrir le Bureau & Chat de l’agent
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2.5 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700"
                    >
                      Terminer
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <div>
                      <div className="font-semibold">Test à blanc appareil validé !</div>
                      <p className="mt-0.5 text-[11px] opacity-90">{dryRun.reportSummary}</p>
                      {dryRun.warningMessage && (
                        <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                          {dryRun.warningMessage}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Garde-fous vérifiés :
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {dryRun.verifiedCapabilities.map((c, idx) => (
                        <div key={idx} className="text-[11px] text-slate-700 dark:text-slate-300 flex gap-1.5">
                          <span className="text-emerald-600 font-bold">✓</span>
                          <span>{c}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 space-y-2 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-600" />
                      Premières actions préparées de A à Z :
                    </div>
                    {dryRun.nextActions.map((act, idx) => (
                      <div key={idx} className="text-[11px] text-slate-700 dark:text-slate-300 flex gap-2">
                        <span className="font-mono font-bold text-sky-600">{idx + 1}.</span>
                        <span>{act}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700"
                    >
                      Ajuster le passeport
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmActivation}
                      disabled={isBusy}
                      className="px-6 py-2.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          Activation...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Confirmer & Activer l’appareil
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
