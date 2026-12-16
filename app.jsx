import { useCallback, useEffect, useMemo, useState } from 'react';
import { AgentAuthPanel } from './components/AgentAuthPanel';
import { AuditTrailDrawer } from './components/AuditTrailDrawer';
import { NexusAppSwitcher } from './components/NexusAppSwitcher';
import { NexusControlBar } from './components/NexusControlBar';
import { NexusTopBar } from './components/NexusTopBar';
import { TabAiMemoryHub } from './components/TabAiMemoryHub';
import { TabAutoFillStudio } from './components/TabAutoFillStudio';
import { TabCommandOverview } from './components/TabCommandOverview';
import { TabPiiProxySandbox } from './components/TabPiiProxySandbox';
import { TabVectorVault } from './components/TabVectorVault';
import { ZeroGravityCommandDock } from './components/ZeroGravityCommandDock';
import {
  ENTERPRISE_CONNECTORS_32,
  INITIAL_DOSSIERS,
  INITIAL_ROLE_AUDIT_LOGS,
  PII_PROXY_SAMPLES,
} from './data/corporateSamples';
import {
  ActiveTabId,
  AgentAuthState,
  AgentId,
  AgentOperation,
  CorporateDocumentMemory,
  CorporateSamplePreset,
  EnterpriseConnector,
  EnterpriseRole,
  KanbanStageId,
  MissionAgentId,
  MissionAgentState,
  OverviewViewMode,
  PlatformTarget,
  RedactionSpan,
  RoleAuditActionType,
  RoleAuditLogEntry,
  RoleScopedDashboardPayload,
  VectorDbStatus,
  VectorSearchHit,
} from './types/nexus';

function nowTimestampHHMMSS(): string {
  return new Date().toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('nexus-theme') === 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    window.localStorage.setItem('nexus-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  const [activeTab, setActiveTab] = useState<ActiveTabId>('overview');
  const [appSwitcherOpen, setAppSwitcherOpen] = useState(false);
  const [auditDrawerOpen, setAuditDrawerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<OverviewViewMode>('graphs');
  const [selectedRole, setSelectedRole] = useState<EnterpriseRole>('Manager');
  const [searchQuery, setSearchQuery] = useState('');

  const [connectors, setConnectors] = useState<EnterpriseConnector[]>(
    ENTERPRISE_CONNECTORS_32
  );
  const [dossiers, setDossiers] =
    useState<CorporateDocumentMemory[]>(INITIAL_DOSSIERS);
  const [activeDossierId, setActiveDossierId] = useState<string>(
    INITIAL_DOSSIERS[0].captureId
  );
  const [studioPopulated, setStudioPopulated] = useState<boolean>(false);
  const [roleAuditLogs, setRoleAuditLogs] = useState<RoleAuditLogEntry[]>(
    INITIAL_ROLE_AUDIT_LOGS
  );

  // Tab 3 PII Proxy Sandbox State
  const [activeSampleId, setActiveSampleId] =
    useState<CorporateSamplePreset['id']>('audit-sample');
  const [proxyRawText, setProxyRawText] = useState<string>(
    PII_PROXY_SAMPLES[0].rawText
  );
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Backend Dashboard, Governance & Vector Vault State
  const [reportingDashboard, setReportingDashboard] =
    useState<RoleScopedDashboardPayload | null>(null);
  const [agentAuthState, setAgentAuthState] = useState<AgentAuthState | null>(
    null
  );
  const [killSwitchEngaged, setKillSwitchEngaged] = useState(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentNotice, setAgentNotice] = useState<{
    allowed: boolean;
    code?: string;
    message: string;
    agentId?: AgentId;
    platform?: PlatformTarget;
    recordsCount?: number;
  } | null>(null);

  const [vectorStatus, setVectorStatus] = useState<VectorDbStatus | null>(null);
  const [vectorHits, setVectorHits] = useState<VectorSearchHit[]>([]);
  const [vectorLoading, setVectorLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  const [missionAgents, setMissionAgents] = useState<MissionAgentState[]>([
    {
      id: 'pii-sentinel',
      name: 'PII Sentinel Agent',
      roleTag: 'Zero-Leak Egress Guard',
      currentTask: 'Scanning outbound prompts for IBAN, NI & API keys',
      progressPct: 94,
      paused: false,
      statusLabel: 'Live Guard',
      lastHeartbeat: nowTimestampHHMMSS(),
      recentLogs: [
        'Tokenized 14 IBAN / Sort Code spans in Q4 Audit Ledger',
        'Blocked 2 unmasked API key tokens prior to LLM egress',
        'Regex + Luhn validation latency holding at 4ms',
      ],
      targetTab: 'pii-proxy',
    },
    {
      id: 'vector-syncer',
      name: 'Cross-AI Vector Syncer',
      roleTag: 'Bi-Directional Memory Mesh',
      currentTask: 'Synchronizing sanitized embeddings across active connectors',
      progressPct: 88,
      paused: false,
      statusLabel: 'Mesh Sync',
      lastHeartbeat: nowTimestampHHMMSS(),
      recentLogs: [
        'Synced Meridian Holdings embeddings across ChatGPT, Claude & Gemini',
        'Verified NetSuite ERP & Workday metadata parity',
        'Zero raw PII stored in local vector index',
      ],
      targetTab: 'memory-hub',
    },
    {
      id: 'compliance-verifier',
      name: 'Compliance Verifier',
      roleTag: 'GDPR / SOX / DORA Attestation',
      currentTask: 'Validating Compliance Artifact diffs & dual-control sign-offs',
      progressPct: 91,
      paused: false,
      statusLabel: 'Policy Check',
      lastHeartbeat: nowTimestampHHMMSS(),
      recentLogs: [
        'Verified GDPR_STRICT_MASK policy on NEX-8421',
        'Checked SOX dual-control gates for Finance sign-off queue',
        'Audit ledger hash chain consistent across active role',
      ],
      targetTab: 'autofill-studio',
    },
  ]);

  const syncedConnectorsCount = useMemo(
    () => connectors.filter((c) => c.connected).length,
    [connectors]
  );

  const activeDossier = useMemo(
    () =>
      dossiers.find((d) => d.captureId === activeDossierId) ?? dossiers[0],
    [dossiers, activeDossierId]
  );

  const recordRoleAudit = useCallback(
    (params: {
      taskId: string;
      actionType: RoleAuditActionType;
      target: string;
      complianceStatus?: RoleAuditLogEntry['complianceStatus'];
      detail: string;
    }) => {
      setRoleAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowTimestampHHMMSS(),
          role: selectedRole,
          taskId: params.taskId,
          actionType: params.actionType,
          target: params.target,
          complianceStatus: params.complianceStatus ?? 'Zero-Leak Verified',
          detail: params.detail,
        },
        ...prev,
      ]);
    },
    [selectedRole]
  );

  const fetchRoleScopedData = useCallback(async (role: EnterpriseRole) => {
    try {
      const [reportRes, authRes] = await Promise.all([
        fetch(`/api/reporting/dashboard?role=${encodeURIComponent(role)}`),
        fetch(`/api/agents/state?role=${encodeURIComponent(role)}`),
      ]);
      if (reportRes.ok) {
        setReportingDashboard(
          (await reportRes.json()) as RoleScopedDashboardPayload
        );
      }
      if (authRes.ok) {
        const auth = (await authRes.json()) as AgentAuthState;
        setAgentAuthState(auth);
        setKillSwitchEngaged(Boolean(auth.killSwitchEngaged));
      }
    } catch {
      // Ignore transient initial fetch failure
    }
  }, []);

  const fetchVectorVault = useCallback(async (query = '') => {
    setVectorLoading(true);
    try {
      const res = await fetch('/api/vectors/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, limit: 25 }),
      });
      if (res.ok) {
        const data = await res.json();
        setVectorHits(data.hits ?? []);
        if (data.dbStatus) setVectorStatus(data.dbStatus);
      }
    } finally {
      setVectorLoading(false);
    }
  }, []);

  const ingestToProxyBackend = useCallback(
    async (dossier: CorporateDocumentMemory) => {
      try {
        const res = await fetch('/api/proxy/ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            payload: {
              captureId: dossier.captureId,
              documentTitle: dossier.documentTitle,
              clientEntity: dossier.clientEntity,
              sourceLabel: dossier.sourceLabel,
              category: dossier.category,
              rawText: dossier.rawText,
              executiveSummary: dossier.executiveSummary,
              keyFindings: dossier.keyFindings,
              recommendations: dossier.recommendations,
              portalFields: {
                entityName: dossier.clientEntity,
                contactReference: dossier.ownerRole,
                accountReference: '[MASKED_IBAN]',
                complianceTier: dossier.enforcedRule,
                authorizedEmail: '[REDACTED_EMAIL]',
                portalNotes: dossier.piiStatusText,
              },
            },
            sourceTool: dossier.sourceLabel,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.dbStatus) setVectorStatus(data.dbStatus);
        }
      } catch {
        // Non-blocking background persistence
      }
    },
    []
  );

  useEffect(() => {
    fetchRoleScopedData(selectedRole);
  }, [selectedRole, fetchRoleScopedData]);

  useEffect(() => {
    ingestToProxyBackend(INITIAL_DOSSIERS[0]).then(() => fetchVectorVault(''));
  }, [ingestToProxyBackend, fetchVectorVault]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = nowTimestampHHMMSS();
      setMissionAgents((prev) =>
        prev.map((agent) => {
          if (agent.paused) return agent;
          const nextPct = agent.progressPct >= 98 ? 78 : agent.progressPct + 3;
          return {
            ...agent,
            progressPct: nextPct,
            lastHeartbeat: now,
          };
        })
      );
    }, 3500);
    return () => window.clearInterval(timer);
  }, []);

  const appendChatter = (
    captureId: string,
    event: Omit<CorporateDocumentMemory['chatter'][number], 'id' | 'timestamp'>
  ) => {
    setDossiers((prev) =>
      prev.map((d) =>
        d.captureId === captureId
          ? {
              ...d,
              chatter: [
                {
                  id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  timestamp: nowTimestampHHMMSS(),
                  ...event,
                },
                ...d.chatter,
              ],
            }
          : d
      )
    );
  };

  const handleSyncCrossAiContext = async () => {
    setIsSyncing(true);
    try {
      await ingestToProxyBackend(activeDossier);
      await fetchVectorVault('');
      appendChatter(activeDossier.captureId, {
        actor: 'Cross-AI Vector Sync',
        role: `${syncedConnectorsCount} Synced Connectors`,
        action: `Synchronized sanitized memory vectors for ${activeDossier.clientEntity} across active connectors.`,
        type: 'ai',
      });
      recordRoleAudit({
        taskId: activeDossier.captureId,
        actionType: 'Vector Synced',
        target: `${syncedConnectorsCount} Enterprise Connectors`,
        detail: `Synced sanitized context for ${activeDossier.clientEntity} across active AI & ERP tools.`,
      });
      setSyncBanner(
        `Cross-AI context synced across ${syncedConnectorsCount} active connectors with 0 PII leaks.`
      );
      setTimeout(() => setSyncBanner(null), 4000);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAutoFillFromTask = (task: {
    id: string;
    taskTitle: string;
    clientEntity: string;
    connectedAiThread: string;
    enforcedRule: string;
    maskedCount: number;
    linkedDossierId: string;
    sanitizedSummary: string;
  }) => {
    const target =
      dossiers.find((d) => d.captureId === task.linkedDossierId) ?? dossiers[0];

    setDossiers((prev) =>
      prev.map((d) =>
        d.captureId === target.captureId
          ? {
              ...d,
              clientEntity: task.clientEntity,
              sourceLabel: task.connectedAiThread,
              enforcedRule: task.enforcedRule,
              executiveSummary: task.sanitizedSummary,
              piiStatusText: `Zero-Leak Verified · ${task.maskedCount} sensitive entities masked under ${task.enforcedRule}`,
              chatter: [
                {
                  id: `ch-${Date.now()}`,
                  timestamp: nowTimestampHHMMSS(),
                  actor: 'Auto-Fill Studio',
                  role: `Task ${task.id}`,
                  action: `Auto-populated Executive Dossier from "${task.taskTitle}" (${task.connectedAiThread}).`,
                  type: 'approval',
                },
                ...d.chatter,
              ],
            }
          : d
      )
    );

    recordRoleAudit({
      taskId: task.id,
      actionType: 'Auto-Fill Executed',
      target: task.connectedAiThread,
      detail: `Populated dossier ${target.captureId} from "${task.taskTitle}" under ${task.enforcedRule}.`,
    });

    setActiveDossierId(target.captureId);
    setStudioPopulated(true);
    setActiveTab('autofill-studio');
  };

  const handleAutoFillFromDossier = (dossier: CorporateDocumentMemory) => {
    setActiveDossierId(dossier.captureId);
    setStudioPopulated(true);
    appendChatter(dossier.captureId, {
      actor: 'Auto-Fill Studio',
      role: 'Kanban Handoff',
      action: `Loaded sanitized dossier "${dossier.documentTitle}" into Auto-Fill Studio.`,
      type: 'approval',
    });
    recordRoleAudit({
      taskId: dossier.captureId,
      actionType: 'Auto-Fill Executed',
      target: dossier.sourceLabel,
      detail: `Opened dossier "${dossier.documentTitle}" from Kanban pipeline into Auto-Fill Studio.`,
    });
    setActiveTab('autofill-studio');
  };

  const handleAdvanceKanbanStage = (
    captureId: string,
    nextStage: KanbanStageId
  ) => {
    setDossiers((prev) =>
      prev.map((d) =>
        d.captureId === captureId
          ? {
              ...d,
              stage: nextStage,
              chatter: [
                {
                  id: `ch-${Date.now()}`,
                  timestamp: nowTimestampHHMMSS(),
                  actor: selectedRole,
                  role: 'Kanban Pipeline',
                  action: `Moved dossier ${captureId} to stage "${nextStage.replace('_', ' ')}".`,
                  type: 'audit',
                },
                ...d.chatter,
              ],
            }
          : d
      )
    );
    recordRoleAudit({
      taskId: captureId,
      actionType: 'Stage Advanced',
      target: nextStage.replace('_', ' '),
      detail: `Advanced dossier ${captureId} to pipeline stage "${nextStage.replace('_', ' ')}".`,
    });
  };

  const handleQuickCreateInStage = (stageId: KanbanStageId) => {
    const candidate = dossiers.find((d) => d.stage !== stageId);
    if (candidate) {
      handleAdvanceKanbanStage(candidate.captureId, stageId);
      return;
    }
    setActiveTab('pii-proxy');
  };

  const handleToggleConnector = (id: string) => {
    setConnectors((prev) =>
      prev.map((c) => (c.id === id ? { ...c, connected: !c.connected } : c))
    );
  };

  const handleSelectPiiSample = (sample: CorporateSamplePreset) => {
    setActiveSampleId(sample.id);
    setProxyRawText(sample.rawText);
    setUploadError(null);
  };

  const handleUploadFileToProxy = async (file: File) => {
    setUploadError(null);
    setIsUploadingFile(true);
    try {
      if (/\.(txt|csv|md)$/i.test(file.name)) {
        const text = await file.text();
        setProxyRawText(text.slice(0, 8000));
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Failed to read file.'));
        reader.onerror = () => reject(new Error('File read error.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: dataUrl,
          mimeType: file.type || 'application/pdf',
          fileName: file.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Document extraction failed.');
      }
      if (data.extraction?.rawText) {
        setProxyRawText(data.extraction.rawText);
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to parse uploaded file.'
      );
    } finally {
      setIsUploadingFile(false);
    }
  };

  const handleSendProxyToAutoFill = async ({
    sanitizedText,
    spans,
    clientReference,
    sourceBadge,
    enforcedRule,
  }: {
    sanitizedText: string;
    spans: RedactionSpan[];
    clientReference: string;
    sourceBadge: string;
    enforcedRule: string;
  }) => {
    const newId = `NEX-${Math.floor(9200 + Math.random() * 799)}`;
    const newDossier: CorporateDocumentMemory = {
      captureId: newId,
      documentTitle: `Sanitized Proxy Briefing · ${clientReference}`,
      clientEntity: clientReference,
      sourceLabel: sourceBadge,
      category: 'financial_audit',
      enforcedRule,
      stage: 'pii_scrubbed',
      hoursSaved: 10,
      sourceAis: sourceBadge.split('+').map((s) => s.trim()),
      maskedFieldsCount: spans.length,
      ownerRole: selectedRole,
      rawText: proxyRawText,
      executiveSummary: sanitizedText,
      keyFindings: [
        `PII Security Proxy scrubbed ${spans.length} sensitive entities (${Array.from(
          new Set(spans.map((s) => s.type))
        ).join(', ') || 'None'}).`,
        `Payload approved under ${enforcedRule} for cross-AI & NetSuite ERP Auto-Fill.`,
      ],
      recommendations: [
        'Complete Manager Sign-Off before archiving to NetSuite ERP Compliance Ledger.',
      ],
      piiStatusText: `Zero-Leak Verified · ${spans.length} sensitive entities masked in real time`,
      chatter: [
        {
          id: `ch-${Date.now()}`,
          timestamp: nowTimestampHHMMSS(),
          actor: 'PII Security Proxy',
          role: 'Sandbox Export',
          action: `Sanitized ${spans.length} sensitive entities and exported context to Auto-Fill Studio (${enforcedRule}).`,
          type: 'proxy',
        },
      ],
    };

    recordRoleAudit({
      taskId: newId,
      actionType: 'PII Scrubbed',
      target: 'Auto-Fill Studio Sandbox',
      detail: `Scrubbed ${spans.length} sensitive entities under ${enforcedRule} before exporting to Auto-Fill Studio.`,
    });

    setDossiers((prev) => [newDossier, ...prev]);
    setActiveDossierId(newId);
    setStudioPopulated(true);
    setActiveTab('autofill-studio');
    await ingestToProxyBackend(newDossier);
    await fetchVectorVault('');
  };

  const handleInsertMemoryContext = () => {
    setStudioPopulated(true);
    appendChatter(activeDossier.captureId, {
      actor: selectedRole,
      role: 'Insert Memory Context',
      action: `Inserted sanitized memory context from ${activeDossier.sourceLabel} (${activeDossier.maskedFieldsCount} PII fields masked).`,
      type: 'ai',
    });
    recordRoleAudit({
      taskId: activeDossier.captureId,
      actionType: 'Auto-Fill Executed',
      target: activeDossier.sourceLabel,
      detail: `Inserted sanitized memory context into Executive Compliance Dossier (${activeDossier.maskedFieldsCount} masked entities).`,
    });
  };

  const handleManagerSignOff = () => {
    const signedAt = nowTimestampHHMMSS();
    const isLeadership =
      selectedRole === 'Manager' ||
      selectedRole === 'Assistant Manager' ||
      selectedRole === 'Project Manager' ||
      selectedRole === 'Product Manager';
    setDossiers((prev) =>
      prev.map((d) =>
        d.captureId === activeDossier.captureId
          ? {
              ...d,
              stage: 'manager_signoff',
              artifactStatus: 'Approved',
              revisionNote: undefined,
              signedOffBy: isLeadership
                ? selectedRole
                : `${selectedRole} (Escalated)`,
              signedOffAt: signedAt,
              chatter: [
                {
                  id: `ch-${Date.now()}`,
                  timestamp: signedAt,
                  actor: selectedRole,
                  role: 'Governance Sign-Off',
                  action: isLeadership
                    ? `Approved & signed off Compliance Artifact ${d.captureId} with zero raw PII leakage.`
                    : `Submitted Compliance Artifact ${d.captureId} for Manager dual-control sign-off.`,
                  type: 'approval',
                },
                ...d.chatter,
              ],
            }
          : d
      )
    );
    recordRoleAudit({
      taskId: activeDossier.captureId,
      actionType: 'Sign-Off',
      target: 'NetSuite ERP · Compliance Ledger',
      complianceStatus: isLeadership ? 'Approved' : 'Escalated',
      detail: isLeadership
        ? `Executive dossier ${activeDossier.captureId} approved and signed off by ${selectedRole}.`
        : `Submitted dossier ${activeDossier.captureId} for dual-control Manager sign-off.`,
    });
  };

  const handleRequestDossierRevision = (comment: string) => {
    const ts = nowTimestampHHMMSS();
    setDossiers((prev) =>
      prev.map((d) =>
        d.captureId === activeDossier.captureId
          ? {
              ...d,
              stage: 'pii_scrubbed',
              artifactStatus: 'Revision Requested',
              revisionNote: comment,
              signedOffBy: undefined,
              signedOffAt: undefined,
              chatter: [
                {
                  id: `ch-${Date.now()}`,
                  timestamp: ts,
                  actor: selectedRole,
                  role: 'Revision Requested',
                  action: `Requested revision on Compliance Artifact ${d.captureId}: "${comment}"`,
                  type: 'audit',
                },
                ...d.chatter,
              ],
            }
          : d
      )
    );
    recordRoleAudit({
      taskId: activeDossier.captureId,
      actionType: 'Revision Requested',
      target: `Artifact ART-${activeDossier.captureId}`,
      complianceStatus: 'Revision Requested',
      detail: `${selectedRole} requested revision: "${comment}"`,
    });
  };

  const handleToggleMissionAgentPause = (agentId: MissionAgentId) => {
    const now = nowTimestampHHMMSS();
    setMissionAgents((prev) =>
      prev.map((a) =>
        a.id === agentId
          ? {
              ...a,
              paused: !a.paused,
              lastHeartbeat: now,
              recentLogs: [
                `${!a.paused ? 'Paused' : 'Resumed'} by ${selectedRole} at ${now}`,
                ...a.recentLogs.slice(0, 2),
              ],
            }
          : a
      )
    );
  };

  const handleTriggerMissionAgentRun = (
    agentId: MissionAgentId,
    promptNote?: string
  ) => {
    const now = nowTimestampHHMMSS();
    const agentObj = missionAgents.find((a) => a.id === agentId);
    const agentName = agentObj?.name ?? agentId;
    setMissionAgents((prev) =>
      prev.map((a) =>
        a.id === agentId
          ? {
              ...a,
              paused: false,
              progressPct: 100,
              lastHeartbeat: now,
              recentLogs: [
                promptNote
                  ? `Dispatched "${promptNote}" at ${now}`
                  : `Manual cycle completed for ${activeDossier.captureId} at ${now}`,
                ...a.recentLogs.slice(0, 2),
              ],
            }
          : a
      )
    );
    recordRoleAudit({
      taskId: activeDossier.captureId,
      actionType: 'Agent Dispatched',
      target: agentName,
      complianceStatus: 'Zero-Leak Verified',
      detail: promptNote
        ? `Dispatched ${agentName} (${selectedRole}): "${promptNote}"`
        : `Triggered autonomous verification cycle on ${agentName}.`,
    });
    if (agentId === 'vector-syncer' && !promptNote) {
      handleSyncCrossAiContext();
    }
  };

  const handleAddChatterNote = (note: string) => {
    appendChatter(activeDossier.captureId, {
      actor: selectedRole,
      role: 'Operator Audit Note',
      action: note,
      type: 'note',
    });
  };

  const handleUpdateStudioField = (
    field: 'clientEntity' | 'executiveSummary' | 'enforcedRule' | 'rawText',
    value: string
  ) => {
    setDossiers((prev) =>
      prev.map((d) =>
        d.captureId === activeDossier.captureId ? { ...d, [field]: value } : d
      )
    );
  };

  const handleUpdateAgentPolicy = async (
    agentId: AgentId,
    updates: {
      canRead?: boolean;
      canWrite?: boolean;
      humanApprovalRequiredForWrite?: boolean;
      allowedPlatforms?: PlatformTarget[];
    }
  ) => {
    setAgentBusy(true);
    try {
      const res = await fetch('/api/agents/policy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, role: selectedRole, ...updates }),
      });
      if (res.ok) setAgentAuthState((await res.json()) as AgentAuthState);
    } finally {
      setAgentBusy(false);
    }
  };

  const handleMintToken = async (agentId: AgentId) => {
    setAgentBusy(true);
    try {
      const res = await fetch('/api/agents/token/mint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, role: selectedRole }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        setAgentAuthState(data.state);
        setAgentNotice({
          allowed: true,
          message: `Issued scoped capability token ${data.tokenId} for ${selectedRole}.`,
        });
      }
    } finally {
      setAgentBusy(false);
    }
  };

  const handleRevokeToken = async (agentId: AgentId) => {
    setAgentBusy(true);
    try {
      const res = await fetch('/api/agents/token/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, role: selectedRole }),
      });
      if (res.ok) {
        setAgentAuthState((await res.json()) as AgentAuthState);
        setAgentNotice({
          allowed: false,
          message: `Revoked capability token for ${agentId}.`,
        });
      }
    } finally {
      setAgentBusy(false);
    }
  };

  const handleExecuteAgentAction = async (params: {
    agentId: AgentId;
    operation: AgentOperation;
    platform: PlatformTarget;
    approvalConfirmed?: boolean;
  }): Promise<boolean> => {
    setAgentBusy(true);
    try {
      const res = await fetch('/api/agents/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: params.agentId,
          role: selectedRole,
          operation: params.operation,
          platform: params.platform,
          payloadText: activeDossier.executiveSummary,
          query: activeDossier.clientEntity,
          approvalConfirmed: Boolean(params.approvalConfirmed),
        }),
      });
      const data = await res.json();
      if (data.state) setAgentAuthState(data.state);
      setAgentNotice({
        allowed: Boolean(res.ok && data.allowed),
        code: data.code,
        message: data.allowed
          ? data.reason
          : data.error || 'Blocked by RBAC policy.',
        agentId: params.agentId,
        platform: params.platform,
      });
      return Boolean(res.ok && data.allowed);
    } finally {
      setAgentBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col architectural-canvas text-[#14171F] dark:text-[#F4F6FA] overflow-x-hidden">
      {/* Subtle 2030 Architectural Glass Grid & Skylight Horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 architectural-grid opacity-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 left-1/4 w-[620px] h-[360px] rounded-full bg-white/70 dark:bg-[#E5C17B]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-20 right-[8%] w-[460px] h-[320px] rounded-full bg-[#B48A3E]/10 dark:bg-[#38BDF8]/10 blur-3xl"
      />

      <div className="relative z-10 flex-1 flex flex-col">
        <NexusTopBar
          activeTab={activeTab}
          appSwitcherOpen={appSwitcherOpen}
          onToggleAppSwitcher={() => setAppSwitcherOpen((prev) => !prev)}
          onSelectTab={(tab) => {
            setAppSwitcherOpen(false);
            setActiveTab(tab);
            if (tab === 'vector-vault') fetchVectorVault('');
          }}
          selectedRole={selectedRole}
          onSelectRole={setSelectedRole}
          syncedConnectorsCount={syncedConnectorsCount}
          totalConnectorsCount={connectors.length}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          auditLogCount={roleAuditLogs.length}
          onOpenAuditTrail={() => setAuditDrawerOpen(true)}
        />

        <NexusControlBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          selectedRole={selectedRole}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSyncContext={handleSyncCrossAiContext}
          isSyncing={isSyncing}
          auditLogCount={roleAuditLogs.length}
          onOpenAuditTrail={() => setAuditDrawerOpen(true)}
        />

        <NexusAppSwitcher
          open={appSwitcherOpen}
          activeTab={activeTab}
          onClose={() => setAppSwitcherOpen(false)}
          onSelectApp={(tab) => {
            setActiveTab(tab);
            if (tab === 'vector-vault') fetchVectorVault('');
          }}
        />

        <AuditTrailDrawer
          open={auditDrawerOpen}
          logs={roleAuditLogs}
          activeRole={selectedRole}
          onClose={() => setAuditDrawerOpen(false)}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-6 pb-24 space-y-5">
          {syncBanner && (
            <div className="rounded-3xl glass-suite px-5 py-3.5 text-xs font-semibold text-[#0F172A] dark:text-[#38BDF8] flex items-center justify-between panel-reveal">
              <span>{syncBanner}</span>
              <button
                type="button"
                onClick={() => setSyncBanner(null)}
                className="text-[#B48A3E] dark:text-[#E5C17B] hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <div key={`${activeTab}-${viewMode}`} className="panel-reveal">
            {activeTab === 'overview' && (
              <TabCommandOverview
                dashboard={reportingDashboard}
                viewMode={viewMode}
                searchQuery={searchQuery}
                dossiers={dossiers}
                missionAgents={missionAgents}
                syncedConnectorsCount={syncedConnectorsCount}
                onToggleAgentPause={handleToggleMissionAgentPause}
                onTriggerAgentRun={(id) => handleTriggerMissionAgentRun(id)}
                onNavigateTab={(tab) => {
                  setActiveTab(tab);
                  if (tab === 'vector-vault') fetchVectorVault('');
                }}
                onAutoFillFromTask={handleAutoFillFromTask}
                onAutoFillFromDossier={handleAutoFillFromDossier}
                onAdvanceKanbanStage={handleAdvanceKanbanStage}
                onOpenAuditTrail={() => setAuditDrawerOpen(true)}
                onQuickCreateInStage={handleQuickCreateInStage}
              />
            )}

            {activeTab === 'memory-hub' && (
              <TabAiMemoryHub
                connectors={connectors}
                onToggleConnector={handleToggleConnector}
              />
            )}

            {activeTab === 'pii-proxy' && (
              <TabPiiProxySandbox
                rawText={proxyRawText}
                activeSampleId={activeSampleId}
                onChangeRawText={setProxyRawText}
                onSelectSample={handleSelectPiiSample}
                onSendToAutoFillStudio={handleSendProxyToAutoFill}
                onApproveProxyArtifact={({
                  sampleId,
                  clientReference,
                  enforcedRule,
                  maskedCount,
                }) =>
                  recordRoleAudit({
                    taskId: `PROXY-${sampleId.toUpperCase()}`,
                    actionType: 'Sign-Off',
                    target: `${clientReference} · ${enforcedRule}`,
                    complianceStatus: 'Approved',
                    detail: `Signed off Compliance Artifact in PII Proxy (${maskedCount} sensitive entities masked).`,
                  })
                }
                onRequestProxyRevision={({
                  sampleId,
                  clientReference,
                  enforcedRule,
                  comment,
                }) =>
                  recordRoleAudit({
                    taskId: `PROXY-${sampleId.toUpperCase()}`,
                    actionType: 'Revision Requested',
                    target: `${clientReference} · ${enforcedRule}`,
                    complianceStatus: 'Revision Requested',
                    detail: `Requested revision on Proxy Artifact: "${comment}"`,
                  })
                }
                onUploadFileToProxy={handleUploadFileToProxy}
                isUploadingFile={isUploadingFile}
                uploadError={uploadError}
              />
            )}

            {activeTab === 'autofill-studio' && (
              <TabAutoFillStudio
                selectedRole={selectedRole}
                activeDossier={activeDossier}
                allDossiers={dossiers}
                isPopulated={studioPopulated}
                onSelectDossier={(id) => {
                  setActiveDossierId(id);
                  setStudioPopulated(true);
                }}
                onInsertMemoryContext={handleInsertMemoryContext}
                onManagerSignOff={handleManagerSignOff}
                onRequestRevision={handleRequestDossierRevision}
                onAddChatterNote={handleAddChatterNote}
                onUpdateField={handleUpdateStudioField}
              />
            )}

            {activeTab === 'governance-rules' && (
              <AgentAuthPanel
                selectedRole={selectedRole}
                authState={agentAuthState}
                killSwitchEngaged={killSwitchEngaged}
                isBusy={agentBusy}
                lastExecutionNotice={agentNotice}
                onUpdatePolicy={handleUpdateAgentPolicy}
                onMintToken={handleMintToken}
                onRevokeToken={handleRevokeToken}
                onExecuteAction={handleExecuteAgentAction}
                onDismissNotice={() => setAgentNotice(null)}
              />
            )}

            {activeTab === 'vector-vault' && (
              <TabVectorVault
                status={vectorStatus}
                hits={vectorHits}
                isLoading={vectorLoading}
                onSearch={fetchVectorVault}
                onRefresh={() => fetchVectorVault('')}
                onClearAll={async () => {
                  await fetch('/api/vectors', { method: 'DELETE' });
                  await fetchVectorVault('');
                }}
              />
            )}
          </div>
        </main>
      </div>

      <ZeroGravityCommandDock
        selectedRole={selectedRole}
        activeDossier={activeDossier}
        syncedConnectorsCount={syncedConnectorsCount}
        isSyncing={isSyncing}
        isDark={isDark}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'vector-vault') fetchVectorVault('');
        }}
        onSelectViewMode={setViewMode}
        onSyncContext={handleSyncCrossAiContext}
        onOpenAuditTrail={() => setAuditDrawerOpen(true)}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onDispatchAgent={handleTriggerMissionAgentRun}
      />
    </div>
  );
}
