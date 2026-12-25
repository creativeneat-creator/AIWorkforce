import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Cpu,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  Package,
  Play,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Terminal,
  Timer,
  Trash2,
  Unlink,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  AgentRecord,
  CmsConnection,
  CmsProvider,
  CompanionDevice,
  ManagedExtensionSpec,
  MissionHandoff,
  MissionRecord,
  Organization,
  RuntimePlatform,
  SoftwareActionLog,
  SupportedLanguage,
  UiMode,
  WorkstyleWorkflow,
} from '../shared/types';
import {
  CONNECTOR_CATEGORY_LABELS,
  PLATFORM_CONNECTORS_CATALOG,
  type ConnectorCategory,
  type PlatformConnectorCatalogItem,
  extractAgentRoleProfile,
  getConnectorSpec,
} from '../shared/roleIntelligence';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { AgentSiteAutopilotModal } from './AgentSiteAutopilotModal';
import { AgentDeviceAutopilotModal } from './AgentDeviceAutopilotModal';
import {
  isEligibleSeoWebsiteProvider,
  type GenuisSeoLaunchTarget,
  type GenuisSeoSiteLinkRecord,
  type GenuisSeoSiteWithCmsSummary,
} from '../shared/genuisSeoBridgeTypes';
import {
  formatDeltaPct,
  getSeoScoreBadgeClasses,
  getSeoSiteCtaLabel,
  getTrackingStatusText,
} from '../lib/genuisSeoClient';

interface SoftwareAndRuntimeProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  organizations?: Organization[];
  agents: AgentRecord[];
  missions: MissionRecord[];
  onRefreshWorkspace: () => Promise<void>;
  onOpenAgentDesk?: (agentId: string) => void;
  onOpenGenuisSeo?: (payload: {
    cmsConnectionId: string;
    siteLabel: string;
    siteUrl: string;
    target: GenuisSeoLaunchTarget;
    initialTab?: 'launch' | 'snippet';
  }) => void;
}

interface SoftwareSpec {
  id: string;
  name: string;
  category: string;
  platforms: RuntimePlatform[];
  preferredLayer: string;
  nativeProtocol: string;
}

interface Phase46StatePayload {
  cmsConnections: CmsConnection[];
  devices: CompanionDevice[];
  softwareActions: SoftwareActionLog[];
  handoffs: MissionHandoff[];
  softwareCatalog: SoftwareSpec[];
  extensionsCatalog?: ManagedExtensionSpec[];
  platformPolicies: Record<
    RuntimePlatform,
    { bridgeMode: string; summary: string; capabilities: string[] }
  >;
}

export const SoftwareAndRuntimeView: React.FC<SoftwareAndRuntimeProps> = ({
  uiMode,
  language,
  organizationId,
  organizations = [],
  agents,
  missions,
  onRefreshWorkspace,
  onOpenAgentDesk,
  onOpenGenuisSeo,
}) => {
  const [tab, setTab] = useState<'cms' | 'software' | 'runtime' | 'browser' | 'workstyle'>('cms');
  const [autopilotModalOpen, setAutopilotModalOpen] = useState(false);
  const [deviceAutopilotOpen, setDeviceAutopilotOpen] = useState(false);
  const [expandedTimelineDeviceId, setExpandedTimelineDeviceId] = useState<string | null>(null);
  const [quickTaskDeviceId, setQuickTaskDeviceId] = useState<string | null>(null);
  const [quickTaskSoftware, setQuickTaskSoftware] = useState('');
  const [quickTaskObjective, setQuickTaskObjective] = useState('');
  const [absenceDurationMins, setAbsenceDurationMins] = useState<number>(240);
  const [absenceScope, setAbsenceScope] = useState<'selected_apps' | 'full_workspace'>('selected_apps');
  const [wooSyncingId, setWooSyncingId] = useState<string | null>(null);
  const [wooSyncResults, setWooSyncResults] = useState<
    Record<
      string,
      {
        ok: boolean;
        productsCount: number;
        lowStockCount: number;
        outOfStockCount: number;
        message: string;
        products: {
          id: number;
          name: string;
          sku: string;
          stockQuantity: number | null;
          stockStatus: string;
          lowStockAlert: boolean;
        }[];
      }
    >
  >({});
  const [relayLoadingDeviceId, setRelayLoadingDeviceId] = useState<string | null>(null);
  const [absenceRelayByDevice, setAbsenceRelayByDevice] = useState<
    Record<
      string,
      {
        briefingScript: string;
        completedCount: number;
        pendingCount: number;
        rolledBackCount: number;
        ttsMode: 'gemini_wav' | 'browser_speech';
        audioBase64?: string | null;
        audioMimeType?: string | null;
        actionsHighlight: string[];
      }
    >
  >({});
  const [shareTargetOrgByWf, setShareTargetOrgByWf] = useState<Record<string, string>>({});
  const [sharingWfId, setSharingWfId] = useState<string | null>(null);
  const [data, setData] = useState<Phase46StatePayload>({
    cmsConnections: [],
    devices: [],
    softwareActions: [],
    handoffs: [],
    softwareCatalog: [],
    platformPolicies: {} as any,
  });

  // Tab 4: Smart Browser snapshot inspector
  const [browserUrl, setBrowserUrl] = useState('https://');
  const [snapshot, setSnapshot] = useState<{
    url: string;
    httpStatus: number;
    title: string;
    headings: string[];
    linksCount: number;
    formsCount: number;
    excerpt: string;
  } | null>(null);

  // Tab 5: 11-step Workstyle Learning
  const [workflows, setWorkflows] = useState<WorkstyleWorkflow[]>([]);
  const [wsTitle, setWsTitle] = useState('');
  const [wsAgentId, setWsAgentId] = useState(agents[0]?.id || '');
  const [wsObservation, setWsObservation] = useState('');

  // Tab 1: Extensions, Réseaux, Messageries & Sites/Apps
  const [connectorCategory, setConnectorCategory] = useState<'all' | ConnectorCategory>('all');
  const [cmsProvider, setCmsProvider] = useState<CmsProvider>('facebook');
  const [cmsLabel, setCmsLabel] = useState('');
  const [cmsUrl, setCmsUrl] = useState('');
  const [cmsUser, setCmsUser] = useState('');
  const [cmsSecret, setCmsSecret] = useState('');
  const [wpTargetId, setWpTargetId] = useState('');
  const [wpTitle, setWpTitle] = useState('');
  const [wpHtml, setWpHtml] = useState('');
  const [wpPublishNow, setWpPublishNow] = useState(false);

  // Tab 2: Software Control
  const [swName, setSwName] = useState('Adobe Photoshop');
  const [swPlatform, setSwPlatform] = useState<RuntimePlatform>('windows');
  const [swAgentId, setSwAgentId] = useState(agents[0]?.id || '');
  const [swObjective, setSwObjective] = useState('');
  const [swCustomCmd, setSwCustomCmd] = useState('');

  // Tab 3: Companion Devices & Cross-Platform Handoff
  const [devName, setDevName] = useState('');
  const [devPlatform, setDevPlatform] = useState<RuntimePlatform>('windows');
  const [devOsVersion, setDevOsVersion] = useState('Windows 11 / 24H2');
  const [handoffMissionId, setHandoffMissionId] = useState(missions[0]?.id || '');
  const [handoffFromId, setHandoffFromId] = useState('');
  const [handoffToId, setHandoffToId] = useState('');
  const [handoffSummary, setHandoffSummary] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [seoLinksByCmsId, setSeoLinksByCmsId] = useState<Record<string, GenuisSeoSiteLinkRecord>>({});

  async function loadPhase46() {
    try {
      const [res, wsRes, seoRes] = await Promise.all([
        apiFetch<Phase46StatePayload>(
          `/api/phase46/state?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ workflows: WorkstyleWorkflow[] }>(
          `/api/phase46/workstyle?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ ok: boolean; sites: GenuisSeoSiteWithCmsSummary[] }>(
          `/api/genuis-seo-bridge/sites?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => ({ ok: false, sites: [] as GenuisSeoSiteWithCmsSummary[] })),
      ]);
      setData(res);
      setWorkflows(wsRes.workflows || []);
      const nextSeoMap: Record<string, GenuisSeoSiteLinkRecord> = {};
      for (const s of seoRes.sites || []) {
        if (s.link) nextSeoMap[s.cmsConnectionId] = s.link;
      }
      setSeoLinksByCmsId(nextSeoMap);
      if (res.softwareCatalog?.length > 0 && !res.softwareCatalog.some((s) => s.name === swName)) {
        setSwName(res.softwareCatalog[0].name);
      }
      if (!wpTargetId && res.cmsConnections[0]) setWpTargetId(res.cmsConnections[0].id);
      if (!handoffFromId && res.devices[0]) setHandoffFromId(res.devices[0].id);
      if (!handoffToId && res.devices[1]) setHandoffToId(res.devices[1].id);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadPhase46();
  }, [organizationId]);

  async function handleInspectBrowser(e: React.FormEvent) {
    e.preventDefault();
    if (!browserUrl.trim() || browserUrl.trim() === 'https://') return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        snapshot: {
          url: string;
          httpStatus: number;
          title: string;
          headings: string[];
          linksCount: number;
          formsCount: number;
          excerpt: string;
        };
      }>('/api/phase46/browser/snapshot', {
        method: 'POST',
        body: JSON.stringify({ organizationId, url: browserUrl.trim() }),
      });
      setSnapshot(res.snapshot);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur inspection URL sécurisée.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLearnWorkstyle(e: React.FormEvent) {
    e.preventDefault();
    if (!wsTitle.trim() || !wsObservation.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/phase46/workstyle/learn', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: wsAgentId || null,
          title: wsTitle.trim(),
          observation: wsObservation.trim(),
          language,
        }),
      });
      setWsTitle('');
      setWsObservation('');
      setNotice('Procédure structurée en 11 étapes prête pour votre validation.');
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur apprentissage Workstyle.');
    } finally {
      setBusy(false);
    }
  }

  async function handleValidateWorkstyle(id: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/phase46/workstyle/${id}/validate`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice('Procédure en 11 étapes validée et activée.');
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur validation Workstyle.');
    } finally {
      setBusy(false);
    }
  }

  async function handleShareWorkstyleGroup(wfId: string) {
    const otherOrgs = organizations.filter((o) => o.id !== organizationId);
    const targetOrganizationId = (shareTargetOrgByWf[wfId] || otherOrgs[0]?.id || '').trim();
    if (!targetOrganizationId) {
      setError('Sélectionnez une organisation cible du groupe (créez-en une seconde si besoin).');
      return;
    }
    setSharingWfId(wfId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ message: string }>(`/api/phase46/workstyle/${wfId}/share-group`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, targetOrganizationId }),
        confirmTitle: 'Partager cette méthode 11 étapes au groupe',
        confirmDescription: 'Dupliquer cette procédure validée dans l’entreprise cible du groupe.',
      });
      setNotice(res.message || 'Procédure partagée au groupe.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de partager cette méthode.');
    } finally {
      setSharingWfId(null);
    }
  }

  async function handleSyncWooStock(connectionId: string, label: string) {
    setWooSyncingId(connectionId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        productsCount: number;
        lowStockCount: number;
        outOfStockCount: number;
        message: string;
        products: {
          id: number;
          name: string;
          sku: string;
          stockQuantity: number | null;
          stockStatus: string;
          lowStockAlert: boolean;
        }[];
      }>(`/api/agents/site-autopilot/connections/${connectionId}/woocommerce/sync-stock`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setWooSyncResults((prev) => ({ ...prev, [connectionId]: res }));
      if (res.ok) {
        setNotice(`${label} : ${res.message}`);
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la synchronisation des stocks WooCommerce.');
    } finally {
      setWooSyncingId(null);
    }
  }

  function speakBriefingInBrowser(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = language === 'en' ? 'en-US' : 'fr-FR';
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  }

  async function handleAbsenceRelay(device: CompanionDevice) {
    setRelayLoadingDeviceId(device.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        briefingScript: string;
        completedCount: number;
        pendingCount: number;
        rolledBackCount: number;
        ttsMode: 'gemini_wav' | 'browser_speech';
        audioBase64?: string | null;
        audioMimeType?: string | null;
        actionsHighlight: string[];
      }>(`/api/devices/autopilot/${device.id}/absence-relay`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, voiceName: 'Kore' }),
      });
      setAbsenceRelayByDevice((prev) => ({ ...prev, [device.id]: res }));
      if (res.ttsMode === 'gemini_wav' && res.audioBase64) {
        const audio = new Audio(`data:${res.audioMimeType || 'audio/wav'};base64,${res.audioBase64}`);
        void audio.play().catch(() => speakBriefingInBrowser(res.briefingScript));
      } else {
        speakBriefingInBrowser(res.briefingScript);
      }
      setNotice(`Relais vocal de retour généré pour « ${device.deviceName} ».`);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la génération du relais d’absence.');
    } finally {
      setRelayLoadingDeviceId(null);
    }
  }

  async function handleSaveCms(e: React.FormEvent) {
    e.preventDefault();
    if (!cmsLabel.trim() || !cmsUrl.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/phase46/cms', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          provider: cmsProvider,
          label: cmsLabel.trim(),
          siteUrl: cmsUrl.trim(),
          username: cmsUser.trim(),
          secretToken: cmsSecret.trim(),
        }),
      });
      setCmsLabel('');
      setCmsUrl('');
      setCmsSecret('');
      setNotice('Extension / plateforme connectée et enregistrée (adresse HTTPS vérifiée).');
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur configuration connecteur.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTestCms(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; details: string }>(`/api/phase46/cms/${id}/test`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      if (res.ok) setNotice(res.details);
      else setError(res.details);
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Test échoué.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCms(id: string, label: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(
        `/api/phase46/cms/${id}?organizationId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      setNotice(`Connecteur « ${label} » supprimé.`);
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Suppression du connecteur impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnectAutopilot(id: string, label: string) {
    await confirmAndRunAction(
      {
        title: `Couper la liaison avec « ${label} »`,
        description:
          'Révocation instantanée : tous les accès de l’agent et la clé chiffrée associée seront immédiatement supprimés, sans aucun impact sur votre site web.',
        confirmLabel: 'Couper la liaison maintenant',
        tone: 'danger',
        successMessage: `Liaison coupée avec « ${label} ». L’agent n’a plus aucun accès.`,
      },
      async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
          await apiFetch('/api/agents/site-autopilot/disconnect', {
            method: 'POST',
            skipConfirm: true,
            body: JSON.stringify({ organizationId, connectionId: id }),
          });
          setNotice(`Liaison coupée immédiatement avec « ${label} ».`);
          await loadPhase46();
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Impossible de couper la liaison.');
          throw err;
        } finally {
          setBusy(false);
        }
      },
    );
  }

  async function handleDisconnectDevice(deviceId: string, deviceName: string) {
    await confirmAndRunAction(
      {
        title: `Couper la liaison avec « ${deviceName} »`,
        description:
          'Révocation instantanée : tous les accès sur votre PC/téléphone et son jeton d’appairage seront immédiatement révoqués, sans impacter vos fichiers.',
        confirmLabel: 'Couper la liaison maintenant',
        tone: 'danger',
        successMessage: `Liaison coupée avec « ${deviceName} ».`,
      },
      async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
          await apiFetch('/api/devices/autopilot/disconnect', {
            method: 'POST',
            skipConfirm: true,
            body: JSON.stringify({ organizationId, deviceId }),
          });
          setNotice(`Liaison coupée immédiatement avec « ${deviceName} ».`);
          await loadPhase46();
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Impossible de couper la liaison appareil.');
          throw err;
        } finally {
          setBusy(false);
        }
      },
    );
  }

  async function handleToggleDeviceDelegation(
    device: CompanionDevice,
    active: boolean,
  ) {
    await confirmAndRunAction(
      {
        title: active
          ? `Activer le Mode Absence sur « ${device.deviceName} »`
          : `Révoquer le Mode Absence sur « ${device.deviceName} »`,
        description: active
          ? `Confirmez la délégation autonome temporaire (${
              absenceScope === 'full_workspace' ? 'carte blanche espace de travail' : 'logiciels sélectionnés'
            } · ${absenceDurationMins > 0 ? `${absenceDurationMins / 60}h` : 'jusqu’à révocation'}). Chaque action sera sauvegardée par snapshot.`
          : 'L’agent repassera immédiatement en mode assistant encadré et ne pourra plus agir sans votre clic de validation.',
        confirmLabel: active ? 'Activer le Mode Absence' : 'Révoquer la délégation',
        tone: active ? 'primary' : 'danger',
        successMessage: active
          ? `Mode Absence activé sur « ${device.deviceName} ».`
          : `Délégation révoquée sur « ${device.deviceName} ».`,
      },
      async () => {
        setBusy(true);
        setError(null);
        try {
          await apiFetch('/api/devices/autopilot/delegation', {
            method: 'POST',
            skipConfirm: true,
            body: JSON.stringify({
              organizationId,
              deviceId: device.id,
              active,
              scope: absenceScope,
              durationMinutes: absenceDurationMins > 0 ? absenceDurationMins : null,
            }),
          });
          setNotice(
            active
              ? `Mode Absence activé sur « ${device.deviceName} ». Vous pourrez tout révoquer et contrôler à votre retour.`
              : `Délégation révoquée sur « ${device.deviceName} ».`,
          );
          await loadPhase46();
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Erreur lors de la mise à jour du mandat.');
          throw err;
        } finally {
          setBusy(false);
        }
      },
    );
  }

  async function handleDispatchDeviceTask(device: CompanionDevice) {
    if (!quickTaskSoftware.trim() || !quickTaskObjective.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; autonomous: boolean }>(
        '/api/devices/autopilot/dispatch-task',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            deviceId: device.id,
            softwareName: quickTaskSoftware.trim(),
            objective: quickTaskObjective.trim(),
            language,
          }),
        },
      );
      setQuickTaskObjective('');
      setQuickTaskDeviceId(null);
      setNotice(
        res.autonomous
          ? `Tâche lancée en autonomie dans « ${quickTaskSoftware} » (snapshot enregistré).`
          : `Tâche préparée pour « ${quickTaskSoftware} » et soumise à validation.`,
      );
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de lancer cette tâche logicielle.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRollbackTimelineEntry(deviceId: string, entryId: string) {
    await confirmAndRunAction(
      {
        title: 'Annuler l’action & restaurer le snapshot',
        description:
          'Restaure l’état précédent enregistré avant cette opération sur l’appareil.',
        confirmLabel: 'Restaurer l’état précédent',
        successMessage: 'Action annulée et snapshot restauré.',
      },
      async () => {
        setBusy(true);
        setError(null);
        try {
          await apiFetch('/api/devices/autopilot/rollback-action', {
            method: 'POST',
            skipConfirm: true,
            body: JSON.stringify({ organizationId, deviceId, entryId }),
          });
          setNotice('Action annulée et état restauré depuis la sauvegarde.');
          await loadPhase46();
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Impossible de restaurer cette action.');
          throw err;
        } finally {
          setBusy(false);
        }
      },
    );
  }

  async function handleSendWordPress(e: React.FormEvent) {
    e.preventDefault();
    if (!wpTargetId || !wpTitle.trim() || !wpHtml.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ postId?: number; link?: string }>(
        `/api/phase46/cms/${wpTargetId}/publish-draft`,
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            title: wpTitle.trim(),
            contentHtml: wpHtml.trim(),
            publishImmediately: wpPublishNow,
            secretToken: cmsSecret.trim() || undefined,
          }),
        },
      );
      setWpTitle('');
      setWpHtml('');
      setNotice(`Article envoyé sur WordPress (ID ${res.postId ?? 'OK'})`);
      await onRefreshWorkspace();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Échec d’envoi vers WordPress.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePlanSoftwareAction(e: React.FormEvent) {
    e.preventDefault();
    if (!swObjective.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ action: SoftwareActionLog }>('/api/phase46/software/plan-action', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          platform: swPlatform,
          agentId: swAgentId || null,
          softwareName: swName,
          objective: swObjective.trim(),
          customCommand: swCustomCmd.trim() || undefined,
          language,
        }),
      });
      setSwObjective('');
      setSwCustomCmd('');
      if (res.action.status === 'blocked') {
        setError(`Action bloquée par sécurité : ${res.action.verificationNotes}`);
      } else {
        setNotice('Action logicielle planifiée et mise en file de validation humaine.');
      }
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur planification action.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResolveSoftwareAction(id: string, decision: 'approve' | 'cancel') {
    setError(null);
    try {
      await apiFetch(`/api/phase46/software/actions/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, decision }),
      });
      await Promise.all([loadPhase46(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur résolution action.');
    }
  }

  async function handleRegisterDevice(e: React.FormEvent) {
    e.preventDefault();
    if (!devName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/phase46/devices', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          deviceName: devName.trim(),
          platform: devPlatform,
          osVersion: devOsVersion.trim(),
        }),
      });
      setDevName('');
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur enregistrement appareil.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateHandoff(e: React.FormEvent) {
    e.preventDefault();
    if (!handoffSummary.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/phase46/handoffs', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          missionId: handoffMissionId || null,
          fromDeviceId: handoffFromId || null,
          toDeviceId: handoffToId || null,
          checkpointSummary: handoffSummary.trim(),
        }),
      });
      setHandoffSummary('');
      setNotice('Point de reprise inter-appareils enregistré.');
      await loadPhase46();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur continuité multi-appareils.');
    } finally {
      setBusy(false);
    }
  }

  const mergedConnectorsCatalog: PlatformConnectorCatalogItem[] =
    data.extensionsCatalog && data.extensionsCatalog.length > 0
      ? data.extensionsCatalog.map((ext) => ({
          provider: ext.provider as CmsProvider,
          category: ext.category,
          label: ext.label,
          shortDesc: ext.shortDesc,
          defaultUrlPlaceholder: ext.defaultUrlPlaceholder,
          usernameLabel: ext.usernameLabel,
          secretLabel: ext.secretLabel,
          setupSteps: ext.setupSteps || [],
          availableScopes: ext.availableScopes || [],
        }))
      : PLATFORM_CONNECTORS_CATALOG;

  const resolveConnectorSpec = (provider: string): PlatformConnectorCatalogItem =>
    mergedConnectorsCatalog.find((c) => c.provider === provider) ||
    getConnectorSpec(provider as CmsProvider);

  const activeSpec = resolveConnectorSpec(cmsProvider);
  const filteredCatalog =
    connectorCategory === 'all'
      ? mergedConnectorsCatalog
      : mergedConnectorsCatalog.filter((c) => c.category === connectorCategory);

  return (
    <div className="space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Extensions, Réseaux Sociaux, Sites Web & Appareils connectés'
              : 'Hub Extensions 20+ Plateformes, Logiciels & Continuité Multi-Appareils'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configurez vos accès préconfigurés (Facebook, Instagram, WhatsApp, WordPress, Shopify, dépôt GitHub ou site/app complète) puis autorisez chaque poste à agir selon ses droits exacts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
          {[
            { id: 'cms' as const, label: 'Extensions, Réseaux & Sites' },
            { id: 'software' as const, label: 'Logiciels' },
            { id: 'runtime' as const, label: 'Appareils' },
            { id: 'browser' as const, label: 'Navigateur IA' },
            { id: 'workstyle' as const, label: 'Méthode 11 étapes' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {tab === 'cms' && (
        <div className="space-y-6">
          {/* Autopilot Smart Discovery Banner */}
          <div className="p-5 rounded-2xl border border-sky-200 dark:border-sky-800 bg-linear-to-r from-sky-50/90 via-white to-sky-50/70 dark:from-sky-950/40 dark:via-slate-900 dark:to-sky-950/30 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-xl bg-sky-600 text-white shrink-0 shadow-xs">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                  Pilote Automatique de Site Web (IA Autopilot)
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300">
                    Scan & Passeport de droits
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl">
                  Liez un employé IA à votre site ou boutique (WordPress, Shopify, Webflow, Custom...). L’agent analyse votre stack en direct, déduit la matrice stricte des autorisations nécessaires et commence à travailler en toute sécurité.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAutopilotModalOpen(true)}
                className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                <Globe className="w-4 h-4" />
                Scanner & Lier un site web
              </button>
              <button
                type="button"
                onClick={() => setDeviceAutopilotOpen(true)}
                className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-sky-700 dark:text-sky-300 flex items-center justify-center gap-2 shadow-2xs transition-colors"
              >
                <Laptop className="w-4 h-4" />
                Lier un PC / Téléphone
              </button>
            </div>
          </div>

          {/* Category Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 w-fit">
            <button
              type="button"
              onClick={() => setConnectorCategory('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                connectorCategory === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Toutes ({mergedConnectorsCatalog.length})
            </button>
            {(Object.keys(CONNECTOR_CATEGORY_LABELS) as ConnectorCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setConnectorCategory(cat);
                  const first = mergedConnectorsCatalog.find((c) => c.category === cat);
                  if (first) setCmsProvider(first.provider);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  connectorCategory === cat
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {CONNECTOR_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {/* Dynamic 3-Step Guide for Selected Platform */}
          <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Guide de connexion · {activeSpec.label}
            </div>
            <p className="text-slate-600 dark:text-slate-400">{activeSpec.shortDesc}</p>
            <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300 pt-0.5">
              {activeSpec.setupSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveCms}
              className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Configurer une extension ou un site
                </h2>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Plateforme préconfigurée
                </label>
                <select
                  value={cmsProvider}
                  onChange={(e) => setCmsProvider(e.target.value as CmsProvider)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {filteredCatalog.map((item) => (
                    <option key={item.provider} value={item.provider}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={cmsLabel}
                onChange={(e) => setCmsLabel(e.target.value)}
                placeholder={`Nom interne (ex. : ${activeSpec.label.split(' ')[0]} Principal)`}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="url"
                value={cmsUrl}
                onChange={(e) => setCmsUrl(e.target.value)}
                placeholder={activeSpec.defaultUrlPlaceholder}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={cmsUser}
                onChange={(e) => setCmsUser(e.target.value)}
                placeholder={activeSpec.usernameLabel}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="password"
                value={cmsSecret}
                onChange={(e) => setCmsSecret(e.target.value)}
                placeholder={activeSpec.secretLabel}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busy || !cmsLabel.trim() || !cmsUrl.trim()}
                className="w-full px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
              >
                Enregistrer le connecteur HTTPS
              </button>
            </form>

            <div className="lg:col-span-7 space-y-6">
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Plateformes, sites & extensions connectées ({data.cmsConnections.length})
                </h3>
                {data.cmsConnections.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Aucune plateforme connectée pour le moment. Connectez ici Facebook, WhatsApp, WordPress, votre dépôt GitHub ou votre application complète, puis assignez les accès dans chaque poste.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.cmsConnections.map((c) => {
                      const spec = resolveConnectorSpec(c.provider);
                      const assignedAgent = c.assignedAgentId
                        ? agents.find((ag) => ag.id === c.assignedAgentId)
                        : null;
                      const grantedAgents = agents.filter((ag) => {
                        if (ag.status !== 'active') return false;
                        const prof = extractAgentRoleProfile(ag);
                        return (prof.platformAccessGrants || []).some(
                          (g) => g.enabled && g.provider === c.provider,
                        );
                      });
                      const allowedPermsCount = (c.permissionsMatrix || []).filter(
                        (p) => p.category !== 'forbidden' && p.granted,
                      ).length;
                      const forbiddenPermsCount = (c.permissionsMatrix || []).filter(
                        (p) => p.category === 'forbidden',
                      ).length;
                      const autonomyBadge =
                        c.autonomyLevel === 'autopilot'
                          ? 'Autopilot Complet'
                          : c.autonomyLevel === 'semi_autonomous'
                            ? 'Semi-Autonome'
                            : c.autonomyLevel === 'assistant'
                              ? 'Assistant & Brouillons'
                              : null;

                      const wooSync = wooSyncResults[c.id];
                      const isWooEligible =
                        c.provider === 'woocommerce' ||
                        c.provider === 'wordpress' ||
                        c.detectedStack?.detectedCms === 'woocommerce';
                      const isSeoEligible = isEligibleSeoWebsiteProvider(c.provider);
                      const seoLink = isSeoEligible ? seoLinksByCmsId[c.id] || null : null;
                      const seoTracking = isSeoEligible ? getTrackingStatusText(seoLink) : null;
                      const seoDelta = formatDeltaPct(seoLink?.visitsDeltaPct);

                      return (
                        <div key={c.id} className="py-3.5 space-y-2.5 text-xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                                <span>{c.label}</span>
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  · {c.detectedStack?.cmsLabel || spec.label}
                                </span>
                                {autonomyBadge && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300">
                                    {autonomyBadge}
                                  </span>
                                )}
                                {isSeoEligible && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${getSeoScoreBadgeClasses(seoLink?.globalScore)}`}
                                  >
                                    {typeof seoLink?.globalScore === 'number'
                                      ? `SEO ${seoLink.globalScore}/100`
                                      : 'SEO prêt'}
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                                {c.siteUrl} · Statut : {c.status}
                              </div>
                              {isSeoEligible && seoTracking && (
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className={`w-1.5 h-1.5 rounded-full ${seoTracking.dotClass}`} />
                                    {seoTracking.label}
                                  </span>
                                  {typeof seoLink?.visits7d === 'number' && (
                                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                                      · {seoLink.visits7d} visites / 7j{seoDelta ? ` (${seoDelta})` : ''}
                                    </span>
                                  )}
                                  {seoLink && seoLink.openCriticalIssues > 0 && (
                                    <span className="text-rose-600 dark:text-rose-400 font-medium">
                                      · {seoLink.openCriticalIssues} point(s) à corriger
                                    </span>
                                  )}
                                </div>
                              )}
                              <div className="text-[11px] text-sky-800 dark:text-sky-300">
                                {assignedAgent || c.assignedAgentName
                                  ? `Agent Autopilot : ${assignedAgent?.name || c.assignedAgentName}${
                                      allowedPermsCount > 0 || forbiddenPermsCount > 0
                                        ? ` · Passeport (${allowedPermsCount} autorisés · ${forbiddenPermsCount} interdits)`
                                        : ''
                                    }`
                                  : grantedAgents.length > 0
                                    ? `Agents autorisés : ${grantedAgents.map((a) => a.name).join(', ')}`
                                    : 'Aucun agent encore autorisé — activez l’accès dans « Entreprises, Postes & Agents ».'}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {isSeoEligible && onOpenGenuisSeo && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenGenuisSeo({
                                        cmsConnectionId: c.id,
                                        siteLabel: c.label,
                                        siteUrl: c.siteUrl,
                                        target: seoLink?.trackingStatus === 'tracking_active' ? 'war_room' : 'setup',
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-2xs transition-colors"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    {getSeoSiteCtaLabel(seoLink)}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenGenuisSeo({
                                        cmsConnectionId: c.id,
                                        siteLabel: c.label,
                                        siteUrl: c.siteUrl,
                                        target: 'analytics',
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/50 font-medium inline-flex items-center gap-1 whitespace-nowrap"
                                    title="Suivre le trafic gratuitement dans Genuis Analytics"
                                  >
                                    <BarChart3 className="w-3.5 h-3.5" />
                                    Analytics
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleTestCms(c.id)}
                                disabled={busy}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                              >
                                Tester connexion
                              </button>
                              {isWooEligible && (
                                <button
                                  type="button"
                                  onClick={() => handleSyncWooStock(c.id, c.label)}
                                  disabled={wooSyncingId === c.id}
                                  className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                                >
                                  {wooSyncingId === c.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Package className="w-3.5 h-3.5" />
                                  )}
                                  Sync Stocks Woo
                                </button>
                              )}
                              {c.assignedAgentId ? (
                                <button
                                  type="button"
                                  onClick={() => handleDisconnectAutopilot(c.id, c.label)}
                                  disabled={busy}
                                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-2xs transition-colors"
                                  title="Révoquer immédiatement tous les accès de l’agent au site"
                                >
                                  <Unlink className="w-3.5 h-3.5" />
                                  Couper la liaison
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCms(c.id, c.label)}
                                  disabled={busy}
                                  title="Supprimer ce connecteur"
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {wooSync && (
                            <div
                              className={`p-3 rounded-lg border text-[11px] space-y-2 ${
                                wooSync.ok
                                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                                  : 'border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                                <span>{wooSync.message}</span>
                                <span className="font-mono-tabular">
                                  {wooSync.productsCount} produits · {wooSync.lowStockCount} alerte(s) · {wooSync.outOfStockCount} rupture(s)
                                </span>
                              </div>
                              {wooSync.products.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                                  {wooSync.products.slice(0, 8).map((p) => (
                                    <div
                                      key={p.id}
                                      className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                                    >
                                      <span className="truncate font-medium">
                                        {p.name} ({p.sku})
                                      </span>
                                      <span
                                        className={`font-mono-tabular shrink-0 font-semibold ${
                                          p.lowStockAlert
                                            ? 'text-red-600 dark:text-red-400'
                                            : 'text-emerald-700 dark:text-emerald-400'
                                        }`}
                                      >
                                        {p.stockQuantity !== null ? `${p.stockQuantity} u.` : p.stockStatus}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            {data.cmsConnections.some((c) => c.provider === 'wordpress') && (
              <form
                onSubmit={handleSendWordPress}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
              >
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Envoyer un article vers WordPress
                </h3>
                <select
                  value={wpTargetId}
                  onChange={(e) => setWpTargetId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.cmsConnections
                    .filter((c) => c.provider === 'wordpress')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.siteUrl})
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  value={wpTitle}
                  onChange={(e) => setWpTitle(e.target.value)}
                  placeholder="Titre de l’article WordPress"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={3}
                  value={wpHtml}
                  onChange={(e) => setWpHtml(e.target.value)}
                  placeholder="Contenu HTML ou paragraphe de l’article..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={wpPublishNow}
                      onChange={(e) => setWpPublishNow(e.target.checked)}
                    />
                    Publier directement (sinon brouillon sécurisé)
                  </label>
                  <button
                    type="submit"
                    disabled={busy || !wpTitle.trim() || !wpHtml.trim()}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white"
                  >
                    {wpPublishNow ? 'Publier sur WordPress' : 'Créer brouillon WordPress'}
                  </button>
                </div>
              </form>
            )}
          </div>
          </div>
        </div>
      )}

      {tab === 'software' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handlePlanSoftwareAction}
              className="lg:col-span-6 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Terminal className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Ordonner une action logicielle contrôlée
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={swName}
                  onChange={(e) => setSwName(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.softwareCatalog.map((sw) => (
                    <option key={sw.id} value={sw.name}>
                      {sw.name} ({sw.category})
                    </option>
                  ))}
                </select>
                <select
                  value={swPlatform}
                  onChange={(e) => setSwPlatform(e.target.value as RuntimePlatform)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="windows">Windows</option>
                  <option value="macos">macOS</option>
                  <option value="linux">Linux</option>
                  <option value="android">Android (API officielles)</option>
                  <option value="ios">iOS (App Intents)</option>
                  <option value="web">Web</option>
                </select>
              </div>
              <select
                value={swAgentId}
                onChange={(e) => setSwAgentId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Agent opérateur (optionnel)</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.roleTitle})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={swObjective}
                onChange={(e) => setSwObjective(e.target.value)}
                placeholder="Ex. : Exporter les calques PSD en PNG optimisés pour le web"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                value={swCustomCmd}
                onChange={(e) => setSwCustomCmd(e.target.value)}
                placeholder="Commande/script optionnel à soumettre au filtre anti-injection"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
              />
              <button
                type="submit"
                disabled={busy || !swObjective.trim()}
                className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                Analyser et préparer l’action
              </button>
            </form>

            <div className="lg:col-span-6 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                File de vérification & exécution logicielle ({data.softwareActions.length})
              </h3>
              {data.softwareActions.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aucune action planifiée. Toutes les commandes passent par le contrôle de sécurité avant approbation.
                </p>
              ) : (
                <div className="space-y-3 max-h-[340px] overflow-y-auto">
                  {data.softwareActions.map((act) => (
                    <div
                      key={act.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {act.softwareName} · {act.integrationLayer}
                        </span>
                        <span className="font-mono-tabular">
                          Risque {act.riskClass} · {act.status}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{act.actionSummary}</p>
                      {act.proposedCommand && (
                        <code className="block p-2 rounded bg-slate-950 text-slate-200 font-mono-tabular text-[11px] overflow-x-auto">
                          {act.proposedCommand}
                        </code>
                      )}
                      {act.verificationNotes && (
                        <p className="text-slate-500 dark:text-slate-400">{act.verificationNotes}</p>
                      )}
                      {act.status === 'awaiting_approval' && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleResolveSoftwareAction(act.id, 'approve')}
                            className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approuver
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveSoftwareAction(act.id, 'cancel')}
                            className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Annuler
                          </button>
                        </div>
                      )}
                      {act.status === 'blocked' && (
                        <div className="text-red-600 dark:text-red-400 inline-flex items-center gap-1 font-medium">
                          <ShieldBan className="w-3.5 h-3.5" /> Bloquée automatiquement
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Adaptateurs logiciels extensibles ({data.softwareCatalog.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {data.softwareCatalog.map((sw) => (
                <div
                  key={sw.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{sw.name}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {sw.category} · {sw.nativeProtocol}
                  </div>
                  <div className="font-mono-tabular text-slate-600 dark:text-slate-300">
                    OS : {sw.platforms.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'runtime' && (
        <div className="space-y-6">
          {/* Device Autopilot & Absence Delegation Banner */}
          <div className="p-5 rounded-2xl border border-sky-200 dark:border-sky-800 bg-linear-to-r from-sky-50/90 via-white to-emerald-50/60 dark:from-sky-950/40 dark:via-slate-900 dark:to-emerald-950/20 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-xl bg-sky-600 text-white shrink-0 shadow-xs">
                <Laptop className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                  Pilote Automatique PC & Téléphone (Passeport & Mode Absence)
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                    Scan Compagnon & Snapshots
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
                  Scannez les programmes installés sur votre PC ou mobile, générez le Passeport de droits et activez le <strong>Mode Absence</strong> pour déléguer vos tâches de A à Z quand vous êtes occupé, avec révocation instantanée au retour.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDeviceAutopilotOpen(true)}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center gap-2 shadow-xs shrink-0 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Lier un PC ou Téléphone (Passeport)
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-6">
            <form
              onSubmit={handleRegisterDevice}
              className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Laptop className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Associer manuellement un appareil (Mode rapide)
                </h2>
              </div>
              <input
                type="text"
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
                placeholder="Ex. : Poste Studio MacBook Pro ou Pixel Terrain"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={devPlatform}
                  onChange={(e) => setDevPlatform(e.target.value as RuntimePlatform)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="windows">Windows</option>
                  <option value="macos">macOS</option>
                  <option value="linux">Linux</option>
                  <option value="android">Android</option>
                  <option value="ios">iOS</option>
                  <option value="tablet">Tablette</option>
                  <option value="web">Web Cloud</option>
                </select>
                <input
                  type="text"
                  value={devOsVersion}
                  onChange={(e) => setDevOsVersion(e.target.value)}
                  placeholder="Version OS"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {data.platformPolicies[devPlatform] && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>{data.platformPolicies[devPlatform].summary}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={busy || !devName.trim()}
                className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white"
              >
                Enregistrer l’appareil dans le maillage
              </button>
            </form>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Appareils connectés & Mandats ({data.devices.length})
              </h3>
              {data.devices.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aucun appareil appairé pour cette organisation.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.devices.map((d) => {
                    const assignedAgent = d.assignedAgentId
                      ? agents.find((ag) => ag.id === d.assignedAgentId)
                      : null;
                    const selectedApps = (d.detectedSoftware || []).filter((s) => s.selectedForAgent);
                    const isAbsenceActive = Boolean(
                      d.autonomyMode === 'absence_delegation' && d.delegationMandate?.active,
                    );
                    const timeline = d.actionTimeline || [];
                    const isExpanded = expandedTimelineDeviceId === d.id;
                    const isQuickTaskOpen = quickTaskDeviceId === d.id;

                    return (
                      <div
                        key={d.id}
                        className={`p-4 rounded-xl border text-xs space-y-2.5 ${
                          isAbsenceActive
                            ? 'border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/15'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                            <Cpu className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                            {d.deviceName}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {d.platform.toUpperCase()} · {d.scanSource === 'live_companion' ? 'Compagnon Live' : 'Profil OS'}
                            </span>
                            {isAbsenceActive ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                                <Timer className="w-3 h-3" />
                                Mode Absence · {d.delegationMandate?.durationLabel || 'Actif'}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                                {d.autonomyMode === 'semi_autonomous' ? 'Semi-Autonome' : 'Assistant Encadré'}
                              </span>
                            )}
                          </div>
                        </div>

                        {(assignedAgent || d.assignedAgentName) && (
                          <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            Employé lié : {assignedAgent?.name || d.assignedAgentName}
                            {assignedAgent?.roleTitle ? ` (${assignedAgent.roleTitle})` : ''}
                          </div>
                        )}

                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          Programmes autorisés :{' '}
                          <strong>
                            {selectedApps.length > 0
                              ? selectedApps.map((a) => a.name).slice(0, 4).join(', ') +
                                (selectedApps.length > 4 ? ` (+${selectedApps.length - 4})` : '')
                              : `${d.detectedSoftware.length} compatibles`}
                          </strong>
                          {d.allowedFolders && d.allowedFolders.length > 0 && (
                            <span> · Dossiers : {d.allowedFolders.join(', ')}</span>
                          )}
                        </div>

                        {isAbsenceActive && d.delegationMandate?.expiresAt && (
                          <div className="text-[11px] text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            Expiration automatique prévue le{' '}
                            {new Date(d.delegationMandate.expiresAt).toLocaleString('fr-FR')} · Arrêt : {d.delegationMandate.emergencyFreezeKey}
                          </div>
                        )}

                        {/* Action Buttons Row */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {isAbsenceActive ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleDeviceDelegation(d, false)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1"
                            >
                              <Clock className="w-3 h-3" />
                              Révoquer le Mode Absence
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={absenceDurationMins}
                                onChange={(e) => setAbsenceDurationMins(Number(e.target.value))}
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                              >
                                <option value={60}>1h</option>
                                <option value={240}>4h</option>
                                <option value={480}>8h</option>
                                <option value={0}>Manuel</option>
                              </select>
                              <select
                                value={absenceScope}
                                onChange={(e) =>
                                  setAbsenceScope(e.target.value as 'selected_apps' | 'full_workspace')
                                }
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                              >
                                <option value="selected_apps">Logiciels cochés</option>
                                <option value="full_workspace">Carte blanche espace</option>
                              </select>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleDeviceDelegation(d, true)}
                                className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 font-semibold inline-flex items-center gap-1"
                              >
                                <Timer className="w-3 h-3" />
                                Mode Absence
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setQuickTaskDeviceId(isQuickTaskOpen ? null : d.id);
                              setQuickTaskSoftware(
                                selectedApps[0]?.name || d.detectedSoftware[0]?.name || 'Microsoft Excel',
                              );
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" />
                            Tâche A→Z
                          </button>

                          <button
                            type="button"
                            onClick={() => setExpandedTimelineDeviceId(isExpanded ? null : d.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Journal ({timeline.length})
                          </button>

                          <button
                            type="button"
                            disabled={relayLoadingDeviceId === d.id}
                            onClick={() => void handleAbsenceRelay(d)}
                            className="px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 hover:bg-sky-100 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                            title="Générer et écouter le relais vocal de retour (60s)"
                          >
                            {relayLoadingDeviceId === d.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            Relais Absence 60s
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDisconnectDevice(d.id, d.deviceName)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold inline-flex items-center gap-1"
                            title="Révoquer immédiatement tous les accès sur cet appareil"
                          >
                            <Unlink className="w-3 h-3" />
                            Couper la liaison
                          </button>
                        </div>

                        {/* Absence Relay Briefing Panel */}
                        {absenceRelayByDevice[d.id] && (
                          <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/20 space-y-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-sky-900 dark:text-sky-200 inline-flex items-center gap-1.5">
                                <Volume2 className="w-3.5 h-3.5 text-sky-600" />
                                Relais de retour exécutif (~60s) ·{' '}
                                {absenceRelayByDevice[d.id].ttsMode === 'gemini_wav'
                                  ? 'Audio HD Gemini'
                                  : 'Synthèse locale navigateur'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  speakBriefingInBrowser(absenceRelayByDevice[d.id].briefingScript)
                                }
                                className="px-2 py-0.5 rounded border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 font-medium"
                              >
                                Réécouter
                              </button>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                              {absenceRelayByDevice[d.id].briefingScript}
                            </p>
                            {absenceRelayByDevice[d.id].audioBase64 && (
                              <audio
                                controls
                                className="w-full h-8"
                                src={`data:${
                                  absenceRelayByDevice[d.id].audioMimeType || 'audio/wav'
                                };base64,${absenceRelayByDevice[d.id].audioBase64}`}
                              />
                            )}
                          </div>
                        )}

                        {/* Quick A-to-Z Task Launcher */}
                        {isQuickTaskOpen && (
                          <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 space-y-2">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              Lancer une tâche dans un logiciel autorisé :
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={quickTaskSoftware}
                                onChange={(e) => setQuickTaskSoftware(e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                              >
                                {(selectedApps.length > 0 ? selectedApps : d.detectedSoftware).map((sw) => (
                                  <option key={sw.name} value={sw.name}>
                                    {sw.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={quickTaskObjective}
                                onChange={(e) => setQuickTaskObjective(e.target.value)}
                                placeholder="Ex. : Trier les factures et exporter le PDF"
                                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setQuickTaskDeviceId(null)}
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                              >
                                Fermer
                              </button>
                              <button
                                type="button"
                                disabled={busy || !quickTaskObjective.trim()}
                                onClick={() => void handleDispatchDeviceTask(d)}
                                className="px-3 py-1 rounded bg-sky-700 hover:bg-sky-800 text-white font-semibold"
                              >
                                Envoyer sur l’appareil
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Black-Box Timeline & Snapshot Rollback */}
                        {isExpanded && (
                          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              Journal Boîte Noire & Snapshots ({timeline.length})
                            </div>
                            {timeline.length === 0 ? (
                              <p className="text-[11px] text-slate-500">Aucune action enregistrée.</p>
                            ) : (
                              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                {timeline.map((entry) => (
                                  <div
                                    key={entry.id}
                                    className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start justify-between gap-2 text-[11px]"
                                  >
                                    <div>
                                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                                        {entry.softwareName} · {entry.status}
                                        {entry.duringAbsence && ' · (Mode Absence)'}
                                      </div>
                                      <div className="text-slate-600 dark:text-slate-300">
                                        {entry.actionSummary}
                                      </div>
                                      {entry.snapshotNote && (
                                        <div className="text-slate-400">{entry.snapshotNote}</div>
                                      )}
                                    </div>
                                    {entry.snapshotAvailable && entry.status !== 'rolled_back' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleRollbackTimelineEntry(d.id, entry.id)}
                                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 inline-flex items-center gap-1"
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                        Annuler
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <form
              onSubmit={handleCreateHandoff}
              className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Continuité des missions entre appareils
                </h2>
              </div>
              <select
                value={handoffMissionId}
                onChange={(e) => setHandoffMissionId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Mission à transférer (optionnel)</option>
                {missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.status})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={handoffFromId}
                  onChange={(e) => setHandoffFromId(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Appareil source</option>
                  {data.devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.deviceName} ({d.platform})
                    </option>
                  ))}
                </select>
                <select
                  value={handoffToId}
                  onChange={(e) => setHandoffToId(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Appareil cible</option>
                  {data.devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.deviceName} ({d.platform})
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={handoffSummary}
                onChange={(e) => setHandoffSummary(e.target.value)}
                placeholder="État de reprise (ex. : Montage prêt sur desktop, validation finale demandée sur iOS)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busy || !handoffSummary.trim()}
                className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                Créer un point de reprise synchronisé
              </button>
            </form>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Points de continuité actifs ({data.handoffs.length})
              </h3>
              {data.handoffs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aucun transfert enregistré.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.handoffs.map((h) => (
                    <div key={h.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {h.checkpointSummary}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                        Statut : {h.status} · {new Date(h.createdAt).toLocaleString('fr-FR')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {tab === 'browser' && (
        <div className="space-y-6">
          <form
            onSubmit={handleInspectBrowser}
            className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row gap-3"
          >
            <input
              type="url"
              value={browserUrl}
              onChange={(e) => setBrowserUrl(e.target.value)}
              placeholder="https://exemple.com"
              className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white whitespace-nowrap"
            >
              {busy ? 'Capture sécurisée...' : 'Inspecter la page en sécurité'}
            </button>
          </form>

          {snapshot && (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {snapshot.title}
                </div>
                <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                  HTTP {snapshot.httpStatus} · {snapshot.linksCount} liens · {snapshot.formsCount} formulaires
                </span>
              </div>
              {snapshot.headings.length > 0 && (
                <div>
                  <div className="font-semibold mb-1">Structure H1–H3 détectée :</div>
                  <ul className="list-disc pl-5 space-y-0.5 text-slate-600 dark:text-slate-300">
                    {snapshot.headings.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <div className="font-semibold mb-1">Extrait textuel :</div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{snapshot.excerpt}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'workstyle' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleLearnWorkstyle}
            className="lg:col-span-5 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Apprendre une méthode de travail (11 étapes)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Décrivez comment vous exécutez une tâche récurrente : l’agent la structure en 11 étapes vérifiables soumises à votre validation.
            </p>
            <input
              type="text"
              value={wsTitle}
              onChange={(e) => setWsTitle(e.target.value)}
              placeholder="Titre de la procédure (ex. : Validation facture & archivage au coffre)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={wsAgentId}
              onChange={(e) => setWsAgentId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Agent associé (optionnel)</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.roleTitle})
                </option>
              ))}
            </select>
            <textarea
              rows={4}
              value={wsObservation}
              onChange={(e) => setWsObservation(e.target.value)}
              placeholder="Décrivez votre séquence habituelle pas à pas..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={busy || !wsTitle.trim() || !wsObservation.trim()}
              className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
            >
              {busy ? 'Structuration 11 étapes...' : 'Générer la procédure en 11 étapes'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Procédures apprises ({workflows.length})
            </h3>
            {workflows.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune procédure enregistrée.</p>
            ) : (
              workflows.map((wf) => (
                <div
                  key={wf.id}
                  className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {wf.title}
                    </div>
                    {wf.status === 'draft' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleValidateWorkstyle(wf.id)}
                        className="px-3 py-1 rounded bg-emerald-700 text-white font-medium"
                      >
                        Valider les 11 étapes
                      </button>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        Validée ({wf.steps.length} étapes)
                      </span>
                    )}
                  </div>
                  <ol className="space-y-1.5 pl-4 list-decimal text-slate-600 dark:text-slate-300">
                    {wf.steps.map((st) => (
                      <li key={st.stepNumber}>
                        <strong>[{st.phase}] {st.title} :</strong> {st.detail}
                      </li>
                    ))}
                  </ol>
                  {wf.status !== 'draft' && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Partager cette méthode validée avec une entreprise du groupe :
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {organizations.filter((o) => o.id !== organizationId).length > 0 ? (
                          <select
                            value={
                              shareTargetOrgByWf[wf.id] ||
                              organizations.find((o) => o.id !== organizationId)?.id ||
                              ''
                            }
                            onChange={(e) =>
                              setShareTargetOrgByWf((prev) => ({
                                ...prev,
                                [wf.id]: e.target.value,
                              }))
                            }
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                          >
                            {organizations
                              .filter((o) => o.id !== organizationId)
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name} ({o.country})
                                </option>
                              ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={shareTargetOrgByWf[wf.id] || ''}
                            onChange={(e) =>
                              setShareTargetOrgByWf((prev) => ({
                                ...prev,
                                [wf.id]: e.target.value,
                              }))
                            }
                            placeholder="ID entreprise du groupe"
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono"
                          />
                        )}
                        <button
                          type="button"
                          disabled={sharingWfId === wf.id}
                          onClick={() => void handleShareWorkstyleGroup(wf.id)}
                          className="px-3 py-1 rounded bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {sharingWfId === wf.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Share2 className="w-3 h-3" />
                          )}
                          Partager au groupe
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <AgentSiteAutopilotModal
        isOpen={autopilotModalOpen}
        onClose={() => setAutopilotModalOpen(false)}
        organizationId={organizationId}
        agents={agents}
        onConnectionSuccess={async () => {
          await loadPhase46();
          await onRefreshWorkspace();
        }}
        onOpenAgentDesk={onOpenAgentDesk}
        onOpenGenuisSeo={
          onOpenGenuisSeo
            ? (conn) =>
                onOpenGenuisSeo({
                  cmsConnectionId: conn.id,
                  siteLabel: conn.label,
                  siteUrl: conn.siteUrl,
                  target: 'setup',
                  initialTab: 'snippet',
                })
            : undefined
        }
      />

      <AgentDeviceAutopilotModal
        isOpen={deviceAutopilotOpen}
        onClose={() => setDeviceAutopilotOpen(false)}
        organizationId={organizationId}
        agents={agents}
        onConnectionSuccess={async () => {
          setTab('runtime');
          await loadPhase46();
          await onRefreshWorkspace();
        }}
        onOpenAgentDesk={onOpenAgentDesk}
      />
    </div>
  );
};
