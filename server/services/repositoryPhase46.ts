import crypto from 'node:crypto';
import type {
  CmsConnection,
  CompanionDevice,
  CreativeArtifact,
  MissionHandoff,
  SoftwareActionLog,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { deleteVaultSecret, readVaultSecret, storeVaultSecret } from './vault.ts';
import {
  handleCmsConnectionCreatedForSeo,
  handleCmsConnectionDeletedForSeo,
} from './genuisSeoBridgeService.ts';

function normalizeDeviceDelegation(device: CompanionDevice): CompanionDevice {
  const mandate = device.delegationMandate;
  if (
    mandate?.active &&
    mandate.expiresAt &&
    !Number.isNaN(Date.parse(mandate.expiresAt)) &&
    Date.parse(mandate.expiresAt) <= Date.now()
  ) {
    return {
      ...device,
      autonomyMode: 'assistant',
      delegationMandate: {
        ...mandate,
        active: false,
        revokedAt: mandate.expiresAt,
        reason: 'Expiration automatique du minuteur d’absence',
      },
    };
  }
  return device;
}

function mapDeviceRow(r: any): CompanionDevice {
  return normalizeDeviceDelegation({
    id: r.id,
    organizationId: r.organization_id,
    deviceName: r.device_name,
    platform: r.platform,
    osVersion: r.os_version,
    companionVersion: r.companion_version,
    bridgeMode: r.bridge_mode,
    detectedSoftware: r.detected_software || [],
    capabilities: r.capabilities || [],
    restrictionPolicy: r.restriction_policy,
    status: r.status,
    lastHeartbeatAt: r.last_heartbeat_at,
    createdAt: r.created_at,
    assignedAgentId: r.assigned_agent_id || null,
    autonomyMode: r.autonomy_mode || 'assistant',
    permissionsMatrix: r.permissions_matrix || [],
    allowedFolders: r.allowed_folders || [],
    delegationMandate: r.delegation_mandate && Object.keys(r.delegation_mandate).length > 0 ? r.delegation_mandate : null,
    actionTimeline: r.action_timeline || [],
    dryRunResult: r.dry_run_result && Object.keys(r.dry_run_result).length > 0 ? r.dry_run_result : null,
    scanSource: r.scan_source || 'browser_os_profile',
  });
}

interface Phase46PreviewState {
  artifacts: CreativeArtifact[];
  cmsConnections: CmsConnection[];
  devices: CompanionDevice[];
  softwareActions: SoftwareActionLog[];
  handoffs: MissionHandoff[];
}

const preview46: Phase46PreviewState = {
  artifacts: [],
  cmsConnections: [],
  devices: [],
  softwareActions: [],
  handoffs: [],
};

export class Phase46Repository {
  async setCmsSecretToken(organizationId: string, connectionId: string, secretToken: string) {
    if (secretToken.trim()) {
      await storeVaultSecret({
        organizationId,
        kind: 'cms_token',
        targetId: connectionId,
        plaintext: secretToken.trim(),
      });
    }
  }

  async getCmsSecretToken(organizationId: string, connectionId: string): Promise<string | undefined> {
    return readVaultSecret({
      organizationId,
      kind: 'cms_token',
      targetId: connectionId,
    });
  }

  async setDeviceSecretToken(organizationId: string, deviceId: string, token: string) {
    if (token.trim()) {
      await storeVaultSecret({
        organizationId,
        kind: 'platform_secret',
        targetId: `device:${deviceId}`,
        plaintext: token.trim(),
      });
    }
  }

  async getDeviceSecretToken(organizationId: string, deviceId: string): Promise<string | undefined> {
    return readVaultSecret({
      organizationId,
      kind: 'platform_secret',
      targetId: `device:${deviceId}`,
    });
  }

  async verifyDeviceSecretToken(organizationId: string, deviceId: string, presentedToken: string): Promise<boolean> {
    const clean = presentedToken.trim();
    if (!clean) return false;
    const expected = await this.getDeviceSecretToken(organizationId, deviceId);
    if (!expected) return false;
    const a = Buffer.from(clean, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  async getState(organizationId: string) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        artifacts: preview46.artifacts.filter((a) => a.organizationId === organizationId),
        cmsConnections: preview46.cmsConnections.filter((c) => c.organizationId === organizationId),
        devices: preview46.devices
          .filter((d) => d.organizationId === organizationId)
          .map(normalizeDeviceDelegation),
        softwareActions: preview46.softwareActions.filter((s) => s.organizationId === organizationId),
        handoffs: preview46.handoffs.filter((h) => h.organizationId === organizationId),
      };
    }

    const [artRes, cmsRes, devRes, actRes, handRes] = await Promise.all([
      admin.from('creative_artifacts').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }).limit(50),
      admin.from('cms_connections').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }),
      admin.from('companion_devices').select('*').eq('organization_id', organizationId).order('last_heartbeat_at', { ascending: false }),
      admin.from('software_action_logs').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }).limit(50),
      admin.from('mission_handoffs').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }).limit(30),
    ]);

    const memArtifacts = preview46.artifacts.filter((a) => a.organizationId === organizationId);
    const memCms = preview46.cmsConnections.filter((c) => c.organizationId === organizationId);
    const memDevices = preview46.devices.filter((d) => d.organizationId === organizationId);
    const memActions = preview46.softwareActions.filter((s) => s.organizationId === organizationId);
    const memHandoffs = preview46.handoffs.filter((h) => h.organizationId === organizationId);

    const dbArtifacts =
      artRes.error && isMissingSchemaTableError(artRes.error)
        ? []
        : (artRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            agentId: r.agent_id,
            modality: r.modality,
            title: r.title,
            brief: r.brief,
            sourceSpec: r.source_spec,
            exportFormat: r.export_format,
            exportContent: r.export_content,
            verificationStatus: r.verification_status,
            r2AssetId: r.r2_asset_id,
            modelUsed: r.model_used,
            createdAt: r.created_at,
          }));
    const dbCms =
      cmsRes.error && isMissingSchemaTableError(cmsRes.error)
        ? []
        : (cmsRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            provider: r.provider,
            label: r.label,
            siteUrl: r.site_url,
            username: r.username,
            authSecretMasked: r.auth_secret_masked,
            status: r.status,
            lastVerifiedAt: r.last_verified_at,
            lastError: r.last_error,
            createdAt: r.created_at,
            assignedAgentId: r.assigned_agent_id || null,
            detectedStack: r.detected_stack || null,
            permissionsMatrix: r.permissions_matrix || [],
            autonomyLevel: r.autonomy_level || 'assistant',
            dryRunResult: r.dry_run_result || null,
          }));
    const dbDevices =
      devRes.error && isMissingSchemaTableError(devRes.error)
        ? []
        : (devRes.data || []).map(mapDeviceRow);
    const dbActions =
      actRes.error && isMissingSchemaTableError(actRes.error)
        ? []
        : (actRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            deviceId: r.device_id,
            agentId: r.agent_id,
            softwareName: r.software_name,
            integrationLayer: r.integration_layer,
            actionSummary: r.action_summary,
            proposedCommand: r.proposed_command,
            riskClass: r.risk_class,
            status: r.status,
            verificationNotes: r.verification_notes,
            createdAt: r.created_at,
          }));
    const dbHandoffs =
      handRes.error && isMissingSchemaTableError(handRes.error)
        ? []
        : (handRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            missionId: r.mission_id,
            fromDeviceId: r.from_device_id,
            toDeviceId: r.to_device_id,
            checkpointSummary: r.checkpoint_summary,
            stateSnapshot: r.state_snapshot || {},
            status: r.status,
            createdAt: r.created_at,
          }));

    return {
      artifacts: [
        ...memArtifacts.filter((m) => !dbArtifacts.some((d) => d.id === m.id)),
        ...dbArtifacts,
      ],
      cmsConnections: [
        ...memCms.filter((m) => !dbCms.some((d) => d.id === m.id)),
        ...dbCms,
      ],
      devices: [
        ...memDevices.filter((m) => !dbDevices.some((d) => d.id === m.id)).map(normalizeDeviceDelegation),
        ...dbDevices,
      ],
      softwareActions: [
        ...memActions.filter((m) => !dbActions.some((d) => d.id === m.id)),
        ...dbActions,
      ],
      handoffs: [
        ...memHandoffs.filter((m) => !dbHandoffs.some((d) => d.id === m.id)),
        ...dbHandoffs,
      ],
    };
  }

  async createArtifact(input: Omit<CreativeArtifact, 'id' | 'createdAt'>): Promise<CreativeArtifact> {
    const createMem = (): CreativeArtifact => {
      const record: CreativeArtifact = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview46.artifacts.unshift(record);
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const { data, error } = await admin
      .from('creative_artifacts')
      .insert({
        organization_id: input.organizationId,
        agent_id: input.agentId || null,
        modality: input.modality,
        title: input.title,
        brief: input.brief,
        source_spec: input.sourceSpec,
        export_format: input.exportFormat,
        export_content: input.exportContent,
        verification_status: input.verificationStatus,
        r2_asset_id: input.r2AssetId || null,
        model_used: input.modelUsed || null,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur sauvegarde création.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      agentId: data.agent_id,
      modality: data.modality,
      title: data.title,
      brief: data.brief,
      sourceSpec: data.source_spec,
      exportFormat: data.export_format,
      exportContent: data.export_content,
      verificationStatus: data.verification_status,
      r2AssetId: data.r2_asset_id,
      modelUsed: data.model_used,
      createdAt: data.created_at,
    };
  }

  async findArtifact(organizationId: string, artifactId: string): Promise<CreativeArtifact | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return (
        preview46.artifacts.find((a) => a.organizationId === organizationId && a.id === artifactId) || null
      );
    }
    const { data, error } = await admin
      .from('creative_artifacts')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', artifactId)
      .maybeSingle();
    if ((error && isMissingSchemaTableError(error)) || !data) {
      return preview46.artifacts.find((a) => a.organizationId === organizationId && a.id === artifactId) || null;
    }
    return {
      id: data.id,
      organizationId: data.organization_id,
      agentId: data.agent_id,
      modality: data.modality,
      title: data.title,
      brief: data.brief,
      sourceSpec: data.source_spec,
      exportFormat: data.export_format,
      exportContent: data.export_content,
      verificationStatus: data.verification_status,
      r2AssetId: data.r2_asset_id,
      modelUsed: data.model_used,
      createdAt: data.created_at,
    };
  }

  async linkArtifactR2(organizationId: string, artifactId: string, r2AssetId: string) {
    const idx = preview46.artifacts.findIndex(
      (a) => a.organizationId === organizationId && a.id === artifactId,
    );
    if (idx !== -1) preview46.artifacts[idx].r2AssetId = r2AssetId;
    const admin = getSupabaseAdmin();
    if (!admin) return;
    await admin
      .from('creative_artifacts')
      .update({ r2_asset_id: r2AssetId })
      .eq('id', artifactId)
      .eq('organization_id', organizationId);
  }

  async createCmsConnection(
    input: Omit<CmsConnection, 'id' | 'createdAt'>,
    rawSecret?: string,
  ): Promise<CmsConnection> {
    const createMem = async (): Promise<CmsConnection> => {
      const record: CmsConnection = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview46.cmsConnections.unshift(record);
      if (rawSecret) await this.setCmsSecretToken(input.organizationId, record.id, rawSecret);
      void handleCmsConnectionCreatedForSeo(record).catch(() => undefined);
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const { data, error } = await admin
      .from('cms_connections')
      .insert({
        organization_id: input.organizationId,
        provider: input.provider,
        label: input.label,
        site_url: input.siteUrl,
        username: input.username || null,
        auth_secret_masked: input.authSecretMasked || null,
        status: input.status,
        assigned_agent_id: input.assignedAgentId || null,
        detected_stack: input.detectedStack || {},
        permissions_matrix: input.permissionsMatrix || [],
        autonomy_level: input.autonomyLevel || 'assistant',
        dry_run_result: input.dryRunResult || {},
      })
      .select('*')
      .single();
    if (
      error &&
      (isMissingSchemaTableError(error) ||
        error.code === '23514' ||
        /check constraint/i.test(error.message || ''))
    ) {
      return createMem();
    }
    if (error || !data) throw new Error(error?.message || 'Erreur enregistrement CMS.');
    if (rawSecret) await this.setCmsSecretToken(input.organizationId, data.id, rawSecret);
    const created: CmsConnection = {
      id: data.id,
      organizationId: data.organization_id,
      provider: data.provider,
      label: data.label,
      siteUrl: data.site_url,
      username: data.username,
      authSecretMasked: data.auth_secret_masked,
      status: data.status,
      lastVerifiedAt: data.last_verified_at,
      lastError: data.last_error,
      createdAt: data.created_at,
      assignedAgentId: data.assigned_agent_id || null,
      detectedStack: data.detected_stack || null,
      permissionsMatrix: data.permissions_matrix || [],
      autonomyLevel: data.autonomy_level || 'assistant',
      dryRunResult: data.dry_run_result || null,
    };
    void handleCmsConnectionCreatedForSeo(created).catch(() => undefined);
    return created;
  }

  async findCmsConnection(organizationId: string, id: string): Promise<CmsConnection | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return preview46.cmsConnections.find((c) => c.organizationId === organizationId && c.id === id) || null;
    }
    const { data, error } = await admin
      .from('cms_connections')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', id)
      .maybeSingle();
    if ((error && isMissingSchemaTableError(error)) || !data) {
      return preview46.cmsConnections.find((c) => c.organizationId === organizationId && c.id === id) || null;
    }
    return {
      id: data.id,
      organizationId: data.organization_id,
      provider: data.provider,
      label: data.label,
      siteUrl: data.site_url,
      username: data.username,
      authSecretMasked: data.auth_secret_masked,
      status: data.status,
      lastVerifiedAt: data.last_verified_at,
      lastError: data.last_error,
      createdAt: data.created_at,
      assignedAgentId: data.assigned_agent_id || null,
      detectedStack: data.detected_stack || null,
      permissionsMatrix: data.permissions_matrix || [],
      autonomyLevel: data.autonomy_level || 'assistant',
      dryRunResult: data.dry_run_result || null,
    };
  }

  async updateCmsStatus(
    organizationId: string,
    id: string,
    status: 'configured' | 'connected' | 'error',
    details: string | null,
  ) {
    const now = new Date().toISOString();
    const idx = preview46.cmsConnections.findIndex((c) => c.organizationId === organizationId && c.id === id);
    if (idx !== -1) {
      preview46.cmsConnections[idx] = {
        ...preview46.cmsConnections[idx],
        status,
        lastVerifiedAt: status === 'connected' ? now : preview46.cmsConnections[idx].lastVerifiedAt,
        lastError: status === 'error' ? details : null,
      };
    }
    const admin = getSupabaseAdmin();
    if (!admin) return;
    await admin
      .from('cms_connections')
      .update({
        status,
        last_verified_at: status === 'connected' ? now : undefined,
        last_error: status === 'error' ? details : null,
      })
      .eq('id', id)
      .eq('organization_id', organizationId);
  }

  async deleteCmsConnection(organizationId: string, id: string): Promise<void> {
    preview46.cmsConnections = preview46.cmsConnections.filter(
      (c) => !(c.organizationId === organizationId && c.id === id),
    );
    await deleteVaultSecret({
      organizationId,
      kind: 'cms_token',
      targetId: id,
    }).catch(() => null);
    const admin = getSupabaseAdmin();
    if (!admin) return;
    const { error } = await admin
      .from('cms_connections')
      .delete()
      .eq('id', id)
      .eq('organization_id', organizationId);
    if (error && !isMissingSchemaTableError(error)) {
      throw new Error(error.message || 'Erreur suppression connecteur.');
    }
    void handleCmsConnectionDeletedForSeo(organizationId, id).catch(() => undefined);
  }

  async registerDevice(
    input: Omit<CompanionDevice, 'id' | 'createdAt' | 'lastHeartbeatAt'>,
    rawDeviceToken?: string,
  ): Promise<CompanionDevice> {
    const now = new Date().toISOString();
    const createMem = async (): Promise<CompanionDevice> => {
      const dev: CompanionDevice = normalizeDeviceDelegation({
        ...input,
        id: crypto.randomUUID(),
        lastHeartbeatAt: now,
        createdAt: now,
      });
      preview46.devices.unshift(dev);
      if (rawDeviceToken) {
        await this.setDeviceSecretToken(input.organizationId, dev.id, rawDeviceToken);
      }
      return dev;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const tokenHash = rawDeviceToken
      ? crypto.createHash('sha256').update(rawDeviceToken).digest('hex')
      : null;

    const { data, error } = await admin
      .from('companion_devices')
      .insert({
        organization_id: input.organizationId,
        device_name: input.deviceName,
        platform: input.platform,
        os_version: input.osVersion,
        companion_version: input.companionVersion,
        bridge_mode: input.bridgeMode,
        detected_software: input.detectedSoftware,
        capabilities: input.capabilities,
        restriction_policy: input.restrictionPolicy,
        status: input.status,
        last_heartbeat_at: now,
        assigned_agent_id: input.assignedAgentId || null,
        autonomy_mode: input.autonomyMode || 'assistant',
        permissions_matrix: input.permissionsMatrix || [],
        allowed_folders: input.allowedFolders || [],
        delegation_mandate: input.delegationMandate || {},
        action_timeline: input.actionTimeline || [],
        dry_run_result: input.dryRunResult || {},
        scan_source: input.scanSource || 'browser_os_profile',
        token_hash: tokenHash,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur enregistrement appareil.');
    if (rawDeviceToken) {
      await this.setDeviceSecretToken(input.organizationId, data.id, rawDeviceToken);
    }
    return {
      ...mapDeviceRow(data),
      assignedAgentName: input.assignedAgentName ?? undefined,
    };
  }

  getMemoryDevices(): CompanionDevice[] {
    return preview46.devices;
  }

  async findDevice(organizationId: string, deviceId: string): Promise<CompanionDevice | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      const found = preview46.devices.find(
        (d) => d.organizationId === organizationId && d.id === deviceId,
      );
      return found ? normalizeDeviceDelegation(found) : null;
    }
    const { data, error } = await admin
      .from('companion_devices')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('id', deviceId)
      .maybeSingle();
    if ((error && isMissingSchemaTableError(error)) || !data) {
      const found = preview46.devices.find(
        (d) => d.organizationId === organizationId && d.id === deviceId,
      );
      return found ? normalizeDeviceDelegation(found) : null;
    }
    return mapDeviceRow(data);
  }

  async updateDevice(
    organizationId: string,
    deviceId: string,
    patch: Partial<Omit<CompanionDevice, 'id' | 'organizationId' | 'createdAt'>>,
  ): Promise<CompanionDevice | null> {
    const idx = preview46.devices.findIndex(
      (d) => d.organizationId === organizationId && d.id === deviceId,
    );
    if (idx !== -1) {
      preview46.devices[idx] = normalizeDeviceDelegation({
        ...preview46.devices[idx],
        ...patch,
      });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return idx !== -1 ? preview46.devices[idx] : null;
    }

    const updates: Record<string, unknown> = {};
    if (patch.deviceName !== undefined) updates.device_name = patch.deviceName;
    if (patch.platform !== undefined) updates.platform = patch.platform;
    if (patch.osVersion !== undefined) updates.os_version = patch.osVersion;
    if (patch.companionVersion !== undefined) updates.companion_version = patch.companionVersion;
    if (patch.bridgeMode !== undefined) updates.bridge_mode = patch.bridgeMode;
    if (patch.detectedSoftware !== undefined) updates.detected_software = patch.detectedSoftware;
    if (patch.capabilities !== undefined) updates.capabilities = patch.capabilities;
    if (patch.restrictionPolicy !== undefined) updates.restriction_policy = patch.restrictionPolicy;
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.lastHeartbeatAt !== undefined) updates.last_heartbeat_at = patch.lastHeartbeatAt;
    if (patch.assignedAgentId !== undefined) updates.assigned_agent_id = patch.assignedAgentId;
    if (patch.autonomyMode !== undefined) updates.autonomy_mode = patch.autonomyMode;
    if (patch.permissionsMatrix !== undefined) updates.permissions_matrix = patch.permissionsMatrix;
    if (patch.allowedFolders !== undefined) updates.allowed_folders = patch.allowedFolders;
    if (patch.delegationMandate !== undefined) updates.delegation_mandate = patch.delegationMandate || {};
    if (patch.actionTimeline !== undefined) updates.action_timeline = patch.actionTimeline;
    if (patch.dryRunResult !== undefined) updates.dry_run_result = patch.dryRunResult || {};
    if (patch.scanSource !== undefined) updates.scan_source = patch.scanSource;

    if (Object.keys(updates).length === 0) {
      return this.findDevice(organizationId, deviceId);
    }

    const { data, error } = await admin
      .from('companion_devices')
      .update(updates)
      .eq('id', deviceId)
      .eq('organization_id', organizationId)
      .select('*')
      .maybeSingle();

    if (error && isMissingSchemaTableError(error)) {
      return idx !== -1 ? preview46.devices[idx] : null;
    }
    if (error) throw new Error(error.message || 'Erreur mise à jour appareil.');
    if (!data) return idx !== -1 ? preview46.devices[idx] : null;
    return mapDeviceRow(data);
  }

  async deleteDevice(organizationId: string, deviceId: string): Promise<void> {
    preview46.devices = preview46.devices.filter(
      (d) => !(d.organizationId === organizationId && d.id === deviceId),
    );
    await deleteVaultSecret({
      organizationId,
      kind: 'platform_secret',
      targetId: `device:${deviceId}`,
    }).catch(() => null);

    const admin = getSupabaseAdmin();
    if (!admin) return;
    const { error } = await admin
      .from('companion_devices')
      .delete()
      .eq('id', deviceId)
      .eq('organization_id', organizationId);
    if (error && !isMissingSchemaTableError(error)) {
      throw new Error(error.message || 'Erreur suppression appareil.');
    }
  }

  async createSoftwareAction(
    input: Omit<SoftwareActionLog, 'id' | 'createdAt'>,
  ): Promise<SoftwareActionLog> {
    const createMem = (): SoftwareActionLog => {
      const log: SoftwareActionLog = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview46.softwareActions.unshift(log);
      return log;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const { data, error } = await admin
      .from('software_action_logs')
      .insert({
        organization_id: input.organizationId,
        device_id: input.deviceId || null,
        agent_id: input.agentId || null,
        software_name: input.softwareName,
        integration_layer: input.integrationLayer,
        action_summary: input.actionSummary,
        proposed_command: input.proposedCommand || null,
        risk_class: input.riskClass,
        status: input.status,
        verification_notes: input.verificationNotes || null,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur journal action logicielle.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      deviceId: data.device_id,
      agentId: data.agent_id,
      softwareName: data.software_name,
      integrationLayer: data.integration_layer,
      actionSummary: data.action_summary,
      proposedCommand: data.proposed_command,
      riskClass: data.risk_class,
      status: data.status,
      verificationNotes: data.verification_notes,
      createdAt: data.created_at,
    };
  }

  async resolveSoftwareAction(
    organizationId: string,
    actionId: string,
    decision: 'approve' | 'cancel',
  ): Promise<SoftwareActionLog> {
    const nextStatus = decision === 'approve' ? 'verified_executed' : 'cancelled';
    const resolveMem = (): SoftwareActionLog => {
      const idx = preview46.softwareActions.findIndex(
        (s) => s.organizationId === organizationId && s.id === actionId,
      );
      if (idx === -1) throw new Error('Action logicielle introuvable.');
      if (preview46.softwareActions[idx].status === 'blocked') {
        throw new Error('Une action bloquée par sécurité ne peut pas être forcée.');
      }
      preview46.softwareActions[idx].status = nextStatus;
      return preview46.softwareActions[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return resolveMem();

    const { data: existing, error: exErr } = await admin
      .from('software_action_logs')
      .select('*')
      .eq('id', actionId)
      .eq('organization_id', organizationId)
      .single();
    if (exErr && isMissingSchemaTableError(exErr)) return resolveMem();
    if (!existing) {
      if (preview46.softwareActions.some((s) => s.organizationId === organizationId && s.id === actionId)) {
        return resolveMem();
      }
      throw new Error('Action logicielle introuvable.');
    }
    if (existing.status === 'blocked') {
      throw new Error('Une action bloquée par sécurité ne peut pas être forcée.');
    }

    const { data, error } = await admin
      .from('software_action_logs')
      .update({ status: nextStatus })
      .eq('id', actionId)
      .eq('organization_id', organizationId)
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return resolveMem();
    if (error || !data) throw new Error(error?.message || 'Erreur validation action.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      deviceId: data.device_id,
      agentId: data.agent_id,
      softwareName: data.software_name,
      integrationLayer: data.integration_layer,
      actionSummary: data.action_summary,
      proposedCommand: data.proposed_command,
      riskClass: data.risk_class,
      status: data.status,
      verificationNotes: data.verification_notes,
      createdAt: data.created_at,
    };
  }

  async createHandoff(input: Omit<MissionHandoff, 'id' | 'createdAt'>): Promise<MissionHandoff> {
    const createMem = (): MissionHandoff => {
      const h: MissionHandoff = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview46.handoffs.unshift(h);
      return h;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();

    const { data, error } = await admin
      .from('mission_handoffs')
      .insert({
        organization_id: input.organizationId,
        mission_id: input.missionId || null,
        from_device_id: input.fromDeviceId || null,
        to_device_id: input.toDeviceId || null,
        checkpoint_summary: input.checkpointSummary,
        state_snapshot: input.stateSnapshot,
        status: input.status,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur création transfert inter-appareils.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      missionId: data.mission_id,
      fromDeviceId: data.from_device_id,
      toDeviceId: data.to_device_id,
      checkpointSummary: data.checkpoint_summary,
      stateSnapshot: data.state_snapshot || {},
      status: data.status,
      createdAt: data.created_at,
    };
  }
}

export const phase46Repo = new Phase46Repository();
