"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { PlanGuard } from "@/components/plan-guard";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Workflow,
  Zap,
  Play,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  GitBranch,
  ShieldCheck,
  Webhook,
  Activity,
  FlaskConical,
  Settings2,
  Eye,
  EyeOff,
  Lock,
  Copy,
  Edit3,
  ExternalLink,
  XCircle,
  SkipForward,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";

// ─── Legacy Rule & Log Types (Preserved) ────────────────────────────

export type AutomationRule = {
  id: string;
  name: string;
  triggerEvent:
    | "leave_submitted"
    | "expense_submitted"
    | "candidate_hired"
    | "ticket_created"
    | "resignation_filed";
  condition: string;
  actionType:
    | "escalate_to_director"
    | "send_slack_alert"
    | "create_it_ticket"
    | "auto_issue_certificate";
  actionDescription: string;
  isActive: boolean;
  executionCount: number;
  lastExecutedAt?: string | null;
};

export type ExecutionLog = {
  id: string;
  ruleId?: string;
  ruleName: string;
  triggerEvent: string;
  entityDetails: string;
  status: "Success" | "Escalated" | "Failed";
  executedAt: string;
};

// ─── Visual DAG & iPaaS Types ───────────────────────────────────────

type WorkflowDagNodeType =
  | "trigger"
  | "condition"
  | "action"
  | "notification"
  | "approval"
  | "delay"
  | "ipaas_webhook";

type ConditionOperator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "in"
  | "exists";

type IpaasProviderKey =
  | "zapier"
  | "n8n"
  | "make"
  | "pabbly_connect"
  | "custom_webhook";

interface WorkflowDagNode {
  id: string;
  type: WorkflowDagNodeType;
  label: string;
  position?: { x: number; y: number };
  config?: Record<string, unknown>;
}

interface WorkflowDagEdge {
  id?: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  label?: string;
}

interface WorkflowDagDefinition {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  triggerEvent: string;
  isActive: boolean;
  version: number;
  nodes: WorkflowDagNode[];
  edges: WorkflowDagEdge[];
  topologicalOrder: string[];
  createdAt: string;
  updatedAt: string;
}

interface DagValidationResult {
  valid: boolean;
  topologicalOrder: string[];
  triggerNodeIds: string[];
  unreachableNodeIds: string[];
  warnings: string[];
  nodeCount: number;
  edgeCount: number;
}

interface WorkflowDagStepTrace {
  nodeId: string;
  nodeType: WorkflowDagNodeType;
  label: string;
  status: "executed" | "simulated" | "skipped" | "failed";
  reason?: string;
  branchTaken?: "true" | "false";
  activatedTargets?: string[];
  skippedTargets?: string[];
  output?: Record<string, unknown>;
  error?: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
}

interface WorkflowDagRun {
  id: string;
  dagId: string;
  dagName: string;
  dagVersion: number;
  triggerEvent: string;
  dryRun: boolean;
  status: "completed" | "simulated" | "failed";
  topologicalOrder: string[];
  executedNodeIds: string[];
  skippedNodeIds: string[];
  failedNodeIds: string[];
  steps: WorkflowDagStepTrace[];
  startedAt: string;
  finishedAt: string;
  durationMs: number;
}

interface IpaasFieldSchema {
  key: string;
  label: string;
  required: boolean;
  secret?: boolean;
  placeholder?: string;
}

interface PublicIpaasConnector {
  providerKey: IpaasProviderKey;
  name: string;
  description: string;
  category: "ipaas" | "webhook";
  enabled: boolean;
  configured: boolean;
  webhookUrl: string | null;
  signatureHeader: string;
  signatureAlgorithm: "hmac-sha256";
  signaturePrefix: "sha256=";
  customHeaders: Record<string, string>;
  hasSigningSecret: boolean;
  hasApiKey: boolean;
  signingSecretMasked: string;
  apiKeyMasked: string;
  replacesWorkdoSkus: string[];
  secretSchema: IpaasFieldSchema[];
  headerSchema: IpaasFieldSchema[];
  docsUrl: string;
  updatedAt: string | null;
}

const TRIGGER_EVENT_OPTIONS = [
  { value: "expense_submitted", label: "Expense Claim Submitted" },
  { value: "leave_submitted", label: "Leave Request Filed" },
  { value: "candidate_hired", label: "Candidate Marked Hired" },
  { value: "ticket_created", label: "Support Ticket Created" },
  { value: "resignation_filed", label: "Resignation Filed" },
  { value: "payroll_approved", label: "Payroll Run Approved" },
  { value: "workflow.manual", label: "Manual / Custom Trigger" },
];

const CONDITION_OPERATORS: Array<{ value: ConditionOperator; label: string }> = [
  { value: "eq", label: "Equals (eq)" },
  { value: "neq", label: "Not Equals (neq)" },
  { value: "gt", label: "Greater Than (gt)" },
  { value: "gte", label: "Greater or Equal (gte)" },
  { value: "lt", label: "Less Than (lt)" },
  { value: "lte", label: "Less or Equal (lte)" },
  { value: "contains", label: "Contains" },
  { value: "in", label: "In List (comma-separated)" },
  { value: "exists", label: "Field Exists" },
];

const IPAAS_PROVIDER_OPTIONS: Array<{ value: IpaasProviderKey; label: string }> = [
  { value: "zapier", label: "Zapier" },
  { value: "n8n", label: "n8n" },
  { value: "make", label: "Make (Integromat)" },
  { value: "pabbly_connect", label: "Pabbly Connect" },
  { value: "custom_webhook", label: "Custom Webhook" },
];

function createStarterDagGraph(triggerEvent = "expense_submitted"): {
  nodes: WorkflowDagNode[];
  edges: WorkflowDagEdge[];
} {
  return {
    nodes: [
      {
        id: "trigger_1",
        type: "trigger",
        label: "Expense Submitted Trigger",
        position: { x: 80, y: 120 },
        config: { triggerEvent },
      },
      {
        id: "cond_1",
        type: "condition",
        label: "High-Value Claim Check",
        position: { x: 320, y: 120 },
        config: { field: "amount", operator: "gt", value: 15000 },
      },
      {
        id: "act_true",
        type: "approval",
        label: "Director Escalation Approval",
        position: { x: 580, y: 40 },
        config: { approverRole: "DIRECTOR", slaHours: 24, escalationAction: "notify_hr" },
      },
      {
        id: "act_false",
        type: "notification",
        label: "Auto-Acknowledge Manager",
        position: { x: 580, y: 200 },
        config: {
          channel: "in_app",
          recipient: "{{employee.email}}",
          subject: "Expense Claim Received",
          message: "Claim for {{amount}} routed for standard approval.",
        },
      },
    ],
    edges: [
      { id: "e_trig_cond", source: "trigger_1", target: "cond_1", sourceHandle: "default", label: "next" },
      { id: "e_cond_true", source: "cond_1", target: "act_true", sourceHandle: "true", label: "true" },
      { id: "e_cond_false", source: "cond_1", target: "act_false", sourceHandle: "false", label: "false" },
    ],
  };
}

function getNodeTypeBadgeVariant(type: WorkflowDagNodeType): "soft" | "warning" | "success" | "info" | "purple" | "outline" {
  switch (type) {
    case "trigger":
      return "soft";
    case "condition":
      return "warning";
    case "ipaas_webhook":
      return "purple";
    case "approval":
      return "info";
    case "action":
    case "notification":
      return "success";
    default:
      return "outline";
  }
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof Error) return err.message || fallback;
  return fallback;
}

function WorkflowsPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || profile?.tenantId || "default";
  const hasTenant = Boolean(tenantId && tenantId !== "default");
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<string>("dags");

  // ── Legacy Rule Modal State (Preserved) ───────────────────────────
  const [isAddRuleOpen, setIsAddRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    name: "",
    triggerEvent: "expense_submitted" as AutomationRule["triggerEvent"],
    condition: "Amount > 15,000",
    actionType: "escalate_to_director" as AutomationRule["actionType"],
    actionDescription: "Auto-escalate for managerial review",
  });

  // ── Visual DAG Builder State ──────────────────────────────────────
  const [isDagModalOpen, setIsDagModalOpen] = useState(false);
  const [editingDagId, setEditingDagId] = useState<string | null>(null);
  const [dagName, setDagName] = useState("");
  const [dagDescription, setDagDescription] = useState("");
  const [dagTriggerEvent, setDagTriggerEvent] = useState("expense_submitted");
  const [dagIsActive, setDagIsActive] = useState(true);
  const [dagNodes, setDagNodes] = useState<WorkflowDagNode[]>(() => createStarterDagGraph().nodes);
  const [dagEdges, setDagEdges] = useState<WorkflowDagEdge[]>(() => createStarterDagGraph().edges);
  const [validationState, setValidationState] = useState<{
    status: "idle" | "valid" | "error";
    result?: DagValidationResult;
    errorMessage?: string;
    errorCode?: string;
    cycleNodes?: string[];
  }>({ status: "idle" });
  const [deleteDagTarget, setDeleteDagTarget] = useState<WorkflowDagDefinition | null>(null);

  // ── Dry-Run Simulator Dialog State ────────────────────────────────
  const [simDag, setSimDag] = useState<WorkflowDagDefinition | null>(null);
  const [simPayloadText, setSimPayloadText] = useState(
    JSON.stringify(
      {
        amount: 25000,
        currency: "INR",
        department: "Engineering",
        employee: { name: "Aarav Sharma", email: "aarav@company.example" },
      },
      null,
      2
    )
  );
  const [simPayloadError, setSimPayloadError] = useState<string | null>(null);
  const [simResult, setSimResult] = useState<WorkflowDagRun | null>(null);

  // ── iPaaS Connector Configure Modal State ─────────────────────────
  const [configConnector, setConfigConnector] = useState<PublicIpaasConnector | null>(null);
  const [ipaasName, setIpaasName] = useState("");
  const [ipaasEnabled, setIpaasEnabled] = useState(true);
  const [ipaasWebhookUrl, setIpaasWebhookUrl] = useState("");
  const [ipaasSignatureHeader, setIpaasSignatureHeader] = useState("X-MasterHRMS-Signature");
  const [ipaasSigningSecret, setIpaasSigningSecret] = useState("");
  const [ipaasApiKey, setIpaasApiKey] = useState("");
  const [showSigningSecret, setShowSigningSecret] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [ipaasHeaders, setIpaasHeaders] = useState<Array<{ key: string; value: string }>>([]);

  // ── Queries ───────────────────────────────────────────────────────

  const {
    data: dags = [],
    isLoading: dagsLoading,
    isError: dagsError,
    refetch: refetchDags,
  } = useQuery<WorkflowDagDefinition[]>({
    queryKey: ["workflow-dags", tenantId],
    queryFn: async () => {
      const res = await api.get("/workflows/dags");
      const payload = res?.data || res || {};
      if (Array.isArray(payload.dags)) return payload.dags;
      if (Array.isArray(payload)) return payload;
      return [];
    },
    enabled: hasTenant,
  });

  const { data: connectors = [], isLoading: connectorsLoading } = useQuery<PublicIpaasConnector[]>({
    queryKey: ["workflow-ipaas-connectors", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/workflows/ipaas/connectors");
        const payload = res?.data || res || {};
        if (Array.isArray(payload.connectors)) return payload.connectors;
        if (Array.isArray(payload)) return payload;
        return [];
      } catch {
        return [];
      }
    },
    enabled: hasTenant,
  });

  const { data: simRuns = [] } = useQuery<WorkflowDagRun[]>({
    queryKey: ["workflow-dag-runs", tenantId, simDag?.id],
    queryFn: async () => {
      if (!simDag?.id) return [];
      try {
        const res = await api.get(`/workflows/dags/${simDag.id}/runs`, { params: { limit: 15 } });
        const payload = res?.data || res || {};
        return Array.isArray(payload.runs) ? payload.runs : Array.isArray(payload) ? payload : [];
      } catch {
        return [];
      }
    },
    enabled: hasTenant && Boolean(simDag?.id),
  });

  // Preserved Legacy Rules Query
  const { data: rules = [] } = useQuery<AutomationRule[]>({
    queryKey: ["automation-rules", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/workflows/rules");
        const payload = res?.data || res || [];
        return Array.isArray(payload) ? payload : [];
      } catch {
        return [];
      }
    },
    enabled: hasTenant,
  });

  // Preserved Legacy Logs Query
  const { data: logs = [] } = useQuery<ExecutionLog[]>({
    queryKey: ["automation-logs", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/workflows/logs");
        const payload = res?.data || res || [];
        return Array.isArray(payload) ? payload : [];
      } catch {
        return [];
      }
    },
    enabled: hasTenant,
  });

  // ── KPI Calculations ──────────────────────────────────────────────

  const kpis = useMemo(() => {
    const activeDags = dags.filter((d) => d.isActive).length;
    const activeRules = rules.filter((r) => r.isActive).length;
    const connectedIpaas = connectors.filter((c) => c.configured && c.enabled).length;
    return {
      activeDags,
      totalDags: dags.length,
      activeRules,
      totalRules: rules.length,
      connectedIpaas,
      totalIpaas: connectors.length || 5,
      recentExecutions: logs.length,
    };
  }, [dags, rules, connectors, logs]);

  // ── DAG Mutations ─────────────────────────────────────────────────

  const validateDagMutation = useMutation({
    mutationFn: async (graph: { nodes: WorkflowDagNode[]; edges: WorkflowDagEdge[] }) => {
      const res = await api.post("/workflows/dags/validate", graph);
      return (res?.data || res || {}) as DagValidationResult;
    },
    onSuccess: (result) => {
      setValidationState({ status: "valid", result });
      toast.success("DAG graph validated with zero cycles.");
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null;
      const cycleNodes = Array.isArray(apiErr?.details?.cycleNodes)
        ? (apiErr?.details?.cycleNodes as string[])
        : undefined;
      setValidationState({
        status: "error",
        errorMessage: getErrorMessage(err, "Graph validation failed."),
        errorCode: apiErr?.code,
        cycleNodes,
      });
      toast.error(getErrorMessage(err, "Graph validation failed."));
    },
  });

  const saveDagMutation = useMutation({
    mutationFn: async (payload: {
      id?: string | null;
      name: string;
      description?: string;
      triggerEvent: string;
      isActive: boolean;
      nodes: WorkflowDagNode[];
      edges: WorkflowDagEdge[];
    }) => {
      if (payload.id) {
        return api.put(`/workflows/dags/${payload.id}`, {
          name: payload.name,
          description: payload.description,
          triggerEvent: payload.triggerEvent,
          isActive: payload.isActive,
          nodes: payload.nodes,
          edges: payload.edges,
        });
      }
      return api.post("/workflows/dags", {
        name: payload.name,
        description: payload.description,
        triggerEvent: payload.triggerEvent,
        isActive: payload.isActive,
        nodes: payload.nodes,
        edges: payload.edges,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflow-dags", tenantId] });
      setIsDagModalOpen(false);
      setEditingDagId(null);
      toast.success(editingDagId ? "Workflow DAG updated." : "Workflow DAG created and validated.");
    },
    onError: (err: unknown) => {
      const apiErr = err instanceof ApiError ? err : null;
      const cycleNodes = Array.isArray(apiErr?.details?.cycleNodes)
        ? (apiErr?.details?.cycleNodes as string[])
        : undefined;
      setValidationState({
        status: "error",
        errorMessage: getErrorMessage(err, "Failed to save workflow DAG."),
        errorCode: apiErr?.code,
        cycleNodes,
      });
      toast.error(getErrorMessage(err, "Failed to save workflow DAG."));
    },
  });

  const toggleDagMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return api.put(`/workflows/dags/${id}`, { isActive });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflow-dags", tenantId] });
      toast.success("Workflow DAG status updated.");
    },
    onError: (err: unknown) => toast.error(getErrorMessage(err, "Failed to update DAG status.")),
  });

  const deleteDagMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/workflows/dags/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflow-dags", tenantId] });
      setDeleteDagTarget(null);
      toast.success("Workflow DAG deleted.");
    },
    onError: (err: unknown) => toast.error(getErrorMessage(err, "Failed to delete workflow DAG.")),
  });

  const runDagMutation = useMutation({
    mutationFn: async ({
      dagId,
      triggerPayload,
      dryRun,
    }: {
      dagId: string;
      triggerPayload: Record<string, unknown>;
      dryRun: boolean;
    }) => {
      const endpoint = dryRun
        ? `/workflows/dags/${dagId}/simulate`
        : `/workflows/dags/${dagId}/execute`;
      const res = await api.post(endpoint, { triggerPayload });
      const data = res?.data || res || {};
      return (data.run || data) as WorkflowDagRun;
    },
    onSuccess: (run, vars) => {
      setSimResult(run);
      qc.invalidateQueries({ queryKey: ["workflow-dag-runs", tenantId, vars.dagId] });
      toast.success(
        vars.dryRun
          ? `Dry-run completed (${run.executedNodeIds?.length || 0} steps executed).`
          : `Live execution finished with status: ${run.status}.`
      );
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to execute workflow DAG."));
    },
  });

  // ── iPaaS Connector Mutation ──────────────────────────────────────

  const saveIpaasMutation = useMutation({
    mutationFn: async (params: {
      providerKey: IpaasProviderKey;
      body: Record<string, unknown>;
    }) => {
      return api.put(`/workflows/ipaas/connectors/${params.providerKey}`, params.body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflow-ipaas-connectors", tenantId] });
      setConfigConnector(null);
      setIpaasSigningSecret("");
      setIpaasApiKey("");
      setShowSigningSecret(false);
      setShowApiKey(false);
      toast.success("iPaaS connector saved and secrets encrypted in Vault.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to save iPaaS connector."));
    },
  });

  // ── Preserved Legacy Rule Mutations ───────────────────────────────

  const createMutation = useMutation({
    mutationFn: async (data: typeof ruleForm) => {
      await api.post("/workflows/rules", data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation-rules", tenantId] });
      setIsAddRuleOpen(false);
      setRuleForm({
        name: "",
        triggerEvent: "expense_submitted",
        condition: "Amount > 15,000",
        actionType: "escalate_to_director",
        actionDescription: "Auto-escalate for managerial review",
      });
      toast.success("Workflow rule saved and activated.");
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to create automation rule.")),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await api.put(`/workflows/rules/${id}`, { isActive });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation-rules", tenantId] });
      toast.success("Rule status updated.");
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to update rule status.")),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/workflows/rules/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automation-rules", tenantId] });
      toast.success("Rule deleted.");
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to delete rule.")),
  });

  const triggerMutation = useMutation({
    mutationFn: async (rule: AutomationRule) => {
      await api.post(`/workflows/rules/${rule.id}/trigger`, {
        entityDetails: `Manual Test Execution (${rule.condition})`,
      });
    },
    onSuccess: (_, rule) => {
      qc.invalidateQueries({ queryKey: ["automation-rules", tenantId] });
      qc.invalidateQueries({ queryKey: ["automation-logs", tenantId] });
      toast.success(`Action executed: ${rule.actionDescription}`);
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to trigger rule.")),
  });

  // ── Builder Helpers ───────────────────────────────────────────────

  function openCreateDagModal() {
    const starter = createStarterDagGraph("expense_submitted");
    setEditingDagId(null);
    setDagName("");
    setDagDescription("");
    setDagTriggerEvent("expense_submitted");
    setDagIsActive(true);
    setDagNodes(starter.nodes);
    setDagEdges(starter.edges);
    setValidationState({ status: "idle" });
    setIsDagModalOpen(true);
  }

  function openEditDagModal(dag: WorkflowDagDefinition) {
    setEditingDagId(dag.id);
    setDagName(dag.name);
    setDagDescription(dag.description || "");
    setDagTriggerEvent(dag.triggerEvent || "expense_submitted");
    setDagIsActive(Boolean(dag.isActive));
    setDagNodes(JSON.parse(JSON.stringify(dag.nodes || [])));
    setDagEdges(JSON.parse(JSON.stringify(dag.edges || [])));
    setValidationState({ status: "idle" });
    setIsDagModalOpen(true);
  }

  function handleAddNode(type: WorkflowDagNodeType) {
    const nextIdx = dagNodes.length + 1;
    const id = `${type}_${nextIdx}`;
    const defaultConfigs: Record<WorkflowDagNodeType, Record<string, unknown>> = {
      trigger: { triggerEvent: dagTriggerEvent },
      condition: { field: "amount", operator: "gt", value: 10000 },
      action: { actionType: "escalate_to_director", description: "Execute automated workflow step" },
      notification: {
        channel: "in_app",
        recipient: "hr_admin",
        subject: "Workflow Notification",
        message: "Event {{event}} processed.",
      },
      approval: { approverRole: "MANAGER", slaHours: 24, escalationAction: "notify_hr" },
      delay: { durationMinutes: 15 },
      ipaas_webhook: { providerKey: "zapier", webhookUrl: "" },
    };
    const defaultLabels: Record<WorkflowDagNodeType, string> = {
      trigger: "Trigger Event",
      condition: "Branch Condition",
      action: "Workflow Action",
      notification: "Send Notification",
      approval: "Approval Gate",
      delay: "Timed Delay",
      ipaas_webhook: "Dispatch iPaaS Webhook",
    };

    const newNode: WorkflowDagNode = {
      id,
      type,
      label: `${defaultLabels[type]} ${nextIdx}`,
      position: { x: 100 + nextIdx * 180, y: 120 },
      config: defaultConfigs[type],
    };

    setDagNodes((prev) => [...prev, newNode]);
    setValidationState({ status: "idle" });
  }

  function handleUpdateNode(index: number, patch: Partial<WorkflowDagNode>) {
    setDagNodes((prev) =>
      prev.map((node, i) => (i === index ? { ...node, ...patch } : node))
    );
    setValidationState({ status: "idle" });
  }

  function handleUpdateNodeConfig(index: number, key: string, value: unknown) {
    setDagNodes((prev) =>
      prev.map((node, i) =>
        i === index ? { ...node, config: { ...(node.config || {}), [key]: value } } : node
      )
    );
    setValidationState({ status: "idle" });
  }

  function handleRemoveNode(nodeId: string) {
    setDagNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setDagEdges((prev) => prev.filter((e) => e.source !== nodeId && e.target !== nodeId));
    setValidationState({ status: "idle" });
  }

  function handleAddEdge() {
    if (dagNodes.length < 2) {
      toast.error("Add at least two nodes before creating an edge.");
      return;
    }
    const source = dagNodes[0].id;
    const target = dagNodes[dagNodes.length - 1].id;
    setDagEdges((prev) => [
      ...prev,
      {
        id: `edge_${Date.now()}`,
        source,
        target,
        sourceHandle: "default",
        label: "next",
      },
    ]);
    setValidationState({ status: "idle" });
  }

  function handleUpdateEdge(index: number, patch: Partial<WorkflowDagEdge>) {
    setDagEdges((prev) => prev.map((edge, i) => (i === index ? { ...edge, ...patch } : edge)));
    setValidationState({ status: "idle" });
  }

  function handleRemoveEdge(index: number) {
    setDagEdges((prev) => prev.filter((_, i) => i !== index));
    setValidationState({ status: "idle" });
  }

  function handleSaveDagSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dagName.trim()) {
      toast.error("Workflow DAG name is required.");
      return;
    }
    saveDagMutation.mutate({
      id: editingDagId,
      name: dagName.trim(),
      description: dagDescription.trim(),
      triggerEvent: dagTriggerEvent,
      isActive: dagIsActive,
      nodes: dagNodes,
      edges: dagEdges,
    });
  }

  function openSimulator(dag: WorkflowDagDefinition) {
    setSimDag(dag);
    setSimResult(null);
    setSimPayloadError(null);
    // Construct a helpful default JSON payload referencing the first condition field if present
    const condNode = dag.nodes.find((n) => n.type === "condition");
    const sample: Record<string, unknown> = {
      amount: 25000,
      department: "Engineering",
      employee: { name: "Aarav Sharma", email: "aarav@company.example" },
    };
    const condField = typeof condNode?.config?.field === "string" ? condNode.config.field.trim() : "";
    if (condField && !condField.includes(".") && !(condField in sample)) {
      sample[condField] = condNode?.config?.value ?? "sample_value";
    }
    setSimPayloadText(JSON.stringify(sample, null, 2));
  }

  function handleRunSimulation(dryRun: boolean) {
    if (!simDag) return;
    try {
      const parsed = JSON.parse(simPayloadText || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setSimPayloadError("Trigger payload must be a valid JSON object.");
        return;
      }
      setSimPayloadError(null);
      runDagMutation.mutate({
        dagId: simDag.id,
        triggerPayload: parsed as Record<string, unknown>,
        dryRun,
      });
    } catch {
      setSimPayloadError("Invalid JSON syntax. Please fix the trigger payload before running.");
    }
  }

  function openIpaasConfigureModal(connector: PublicIpaasConnector) {
    setConfigConnector(connector);
    setIpaasName(connector.name);
    setIpaasEnabled(connector.configured ? connector.enabled : true);
    setIpaasWebhookUrl(connector.webhookUrl || "");
    setIpaasSignatureHeader(connector.signatureHeader || "X-MasterHRMS-Signature");
    setIpaasSigningSecret("");
    setIpaasApiKey("");
    setShowSigningSecret(false);
    setShowApiKey(false);
    const entries = Object.entries(connector.customHeaders || {}).map(([key, value]) => ({
      key,
      value,
    }));
    if (entries.length === 0 && connector.headerSchema?.length > 0) {
      setIpaasHeaders(connector.headerSchema.map((h) => ({ key: h.key, value: "" })));
    } else {
      setIpaasHeaders(entries);
    }
  }

  function handleSaveIpaasSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configConnector) return;
    if (!ipaasWebhookUrl.trim()) {
      toast.error("HTTPS webhook URL is required.");
      return;
    }

    const customHeaders: Record<string, string> = {};
    for (const row of ipaasHeaders) {
      if (row.key.trim() && row.value.trim()) {
        customHeaders[row.key.trim()] = row.value.trim();
      }
    }

    const body: Record<string, unknown> = {
      name: ipaasName.trim() || configConnector.name,
      enabled: ipaasEnabled,
      webhookUrl: ipaasWebhookUrl.trim(),
      signatureHeader: ipaasSignatureHeader.trim() || configConnector.signatureHeader,
      customHeaders,
    };

    // Only transmit newly entered secrets so existing Vault secrets are preserved when blank
    if (ipaasSigningSecret.trim().length > 0) {
      body.signingSecret = ipaasSigningSecret.trim();
    }
    if (ipaasApiKey.trim().length > 0) {
      body.apiKey = ipaasApiKey.trim();
    }

    saveIpaasMutation.mutate({
      providerKey: configConnector.providerKey,
      body,
    });
  }

  function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleForm.name.trim()) {
      toast.error("Rule name is required.");
      return;
    }
    createMutation.mutate(ruleForm);
  }

  function copyToClipboard(text: string, label: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => toast.success(`${label} copied to clipboard.`),
        () => toast.error("Failed to copy to clipboard.")
      );
    }
  }

  return (
    <PlanGuard moduleName="Automation Workflows" requiredPlan="free">
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          title="Workflow Automation & Visual DAG Studio"
          description="Orchestrate cycle-safe branching DAG workflows, test payloads in the dry-run simulator, connect Vault-encrypted iPaaS webhooks, and maintain legacy automation rules."
          icon={Workflow}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => setIsAddRuleOpen(true)}>
                <Zap className="size-4" />
                New Legacy Rule
              </Button>
              <Button variant="primary" size="sm" onClick={openCreateDagModal}>
                <Plus className="size-4" />
                Create Visual DAG
              </Button>
            </>
          }
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Active DAGs"
            value={kpis.activeDags}
            description={`${kpis.totalDags} total validated graphs`}
            icon={GitBranch}
            variant="primary"
            isLoading={dagsLoading}
          />
          <StatCard
            title="Legacy Rules"
            value={kpis.activeRules}
            description={`${kpis.totalRules} total IF-THEN rules`}
            icon={Zap}
            variant="info"
          />
          <StatCard
            title="Connected iPaaS Rails"
            value={`${kpis.connectedIpaas} / ${kpis.totalIpaas}`}
            description="AES-256-GCM Vault encrypted"
            icon={Webhook}
            variant="success"
            isLoading={connectorsLoading}
          />
          <StatCard
            title="Recent Executions"
            value={kpis.recentExecutions}
            description="Logged rule runs in history"
            icon={Activity}
            variant="purple"
          />
        </div>

        {dagsError && (
          <div
            role="alert"
            data-testid="workflows-error-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground"
          >
            <span>Unable to load workflow definitions. Please check your connection and try again.</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 px-4"
              onClick={() => refetchDags()}
            >
              Retry
            </Button>
          </div>
        )}

        {/* Single-row horizontally scrollable TabsList with non-color-only active bottom border */}
        <Tabs sidebarMenu={false} value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList
            aria-label="Workflow automation workspaces"
            className="flex flex-nowrap overflow-x-auto w-full justify-start h-auto rounded-none border-b border-border bg-transparent p-0 gap-1"
          >
            <TabsTrigger
              value="dags"
              className="shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none gap-2 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <GitBranch className="size-4" />
              Visual DAG Studio ({dags.length})
            </TabsTrigger>
            <TabsTrigger
              value="ipaas"
              className="shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none gap-2 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <Webhook className="size-4" />
              iPaaS Connectors ({kpis.connectedIpaas}/{kpis.totalIpaas})
            </TabsTrigger>
            <TabsTrigger
              value="rules"
              className="shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none gap-2 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <Workflow className="size-4" />
              Automation Rules ({rules.length})
            </TabsTrigger>
            <TabsTrigger
              value="logs"
              className="shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground shadow-none gap-2 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <Activity className="size-4" />
              Execution Logs ({logs.length})
            </TabsTrigger>
          </TabsList>

          {/* ===================== TAB 1: VISUAL DAG STUDIO ===================== */}
          <TabsContent value="dags" className="space-y-4">
            <Alert variant="ghost-primary" icon={<ShieldCheck className="size-4" />}>
              <AlertTitle>Cycle-Safe Topological Execution Engine</AlertTitle>
              <AlertDescription>
                Every workflow graph is validated via Kahn&apos;s algorithm to reject cycles and self-loops. Conditional branches evaluate safe dot-path rules with zero eval, and outbound iPaaS nodes sign payloads with HMAC-SHA256.
              </AlertDescription>
            </Alert>

            {dags.length === 0 ? (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="py-12 text-center space-y-3">
                  <div className="size-12 mx-auto rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <GitBranch className="size-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-foreground">No Visual DAG Workflows Yet</h2>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      Create your first multi-step DAG workflow with conditional branching, approval gates, and signed iPaaS webhook dispatch.
                    </p>
                  </div>
                  <Button variant="primary" size="sm" onClick={openCreateDagModal}>
                    <Plus className="size-4" />
                    Create Visual DAG
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {dags.map((dag) => {
                  const nodeById = new Map((dag.nodes || []).map((n) => [n.id, n]));
                  const orderedIds =
                    Array.isArray(dag.topologicalOrder) && dag.topologicalOrder.length > 0
                      ? dag.topologicalOrder
                      : (dag.nodes || []).map((n) => n.id);

                  return (
                    <Card
                      key={dag.id}
                      className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col justify-between hover:border-primary/40 transition-colors"
                    >
                      <CardHeader className="pb-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <CardTitle className="text-base font-semibold truncate">
                                {dag.name}
                              </CardTitle>
                              <Badge variant="outline" className="text-[10px] font-mono">
                                v{dag.version || 1}
                              </Badge>
                            </div>
                            {dag.description && (
                              <CardDescription className="text-xs line-clamp-2">
                                {dag.description}
                              </CardDescription>
                            )}
                          </div>
                          <Badge variant={dag.isActive ? "success" : "secondary"} className="shrink-0">
                            {dag.isActive ? "Active" : "Paused"}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <Badge variant="soft" className="font-mono text-[11px]">
                            {dag.triggerEvent}
                          </Badge>
                          <span className="text-muted-foreground">
                            {dag.nodes?.length || 0} nodes / {dag.edges?.length || 0} edges
                          </span>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-4">
                        {/* Visual Topological Pipeline Strip */}
                        <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                            Topological Execution Order
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {orderedIds.map((nid, idx) => {
                              const node = nodeById.get(nid);
                              if (!node) return null;
                              return (
                                <div key={nid} className="inline-flex items-center gap-1.5">
                                  <Badge variant={getNodeTypeBadgeVariant(node.type)} className="text-[11px]">
                                    <span className="font-mono opacity-75 mr-1">{node.type}</span>
                                    {node.label}
                                  </Badge>
                                  {idx < orderedIds.length - 1 && (
                                    <ArrowRight className="size-3 text-muted-foreground shrink-0" />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] text-muted-foreground">
                            Updated {new Date(dag.updatedAt).toLocaleString()}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Button
                              type="button"
                              size="xs"
                              variant="soft"
                              onClick={() => openSimulator(dag)}
                            >
                              <FlaskConical className="size-3.5" />
                              Dry-Run
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => openEditDagModal(dag)}
                            >
                              <Edit3 className="size-3.5" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              disabled={toggleDagMutation.isPending}
                              onClick={() =>
                                toggleDagMutation.mutate({ id: dag.id, isActive: !dag.isActive })
                              }
                            >
                              {dag.isActive ? "Pause" : "Activate"}
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              className="text-rose-600 hover:bg-rose-500/10"
                              aria-label={`Delete workflow ${dag.name}`}
                              onClick={() => setDeleteDagTarget(dag)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* ===================== TAB 2: iPaaS CONNECTORS ===================== */}
          <TabsContent value="ipaas" className="space-y-4">
            <Alert variant="ghost-info" icon={<Lock className="size-4" />}>
              <AlertTitle>Vault-Encrypted iPaaS & Webhook Rails</AlertTitle>
              <AlertDescription>
                All HMAC signing secrets and API keys are encrypted at rest using AES-256-GCM bound to your tenant workspace. Outbound endpoints are verified by the SSRF egress guard to permit public HTTPS URLs only.
              </AlertDescription>
            </Alert>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {connectors.map((conn) => (
                <Card
                  key={conn.providerKey}
                  className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col justify-between"
                >
                  <CardHeader className="pb-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Webhook className="size-4 text-primary shrink-0" />
                          <CardTitle className="text-base font-semibold">{conn.name}</CardTitle>
                        </div>
                        <Badge variant="outline" className="text-[10px] uppercase tracking-wider">
                          {conn.category}
                        </Badge>
                      </div>
                      <Badge
                        variant={
                          conn.configured && conn.enabled
                            ? "success"
                            : conn.configured
                              ? "warning"
                              : "secondary"
                        }
                      >
                        {conn.configured && conn.enabled
                          ? "Connected"
                          : conn.configured
                            ? "Paused"
                            : "Not Configured"}
                      </Badge>
                    </div>
                    <CardDescription className="text-xs leading-relaxed">
                      {conn.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Endpoint</span>
                        <span className="font-mono text-[11px] truncate max-w-[180px]" title={conn.webhookUrl || "Not configured"}>
                          {conn.webhookUrl || "Not set"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Signature Header</span>
                        <span className="font-mono text-[11px]">{conn.signatureHeader}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">HMAC Secret</span>
                        <span className="font-mono text-[11px]">
                          {conn.hasSigningSecret ? conn.signingSecretMasked || "Vault Encrypted" : "Auto-generated on save"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">API / Bearer Key</span>
                        <span className="font-mono text-[11px]">
                          {conn.hasApiKey ? conn.apiKeyMasked || "Configured" : "Optional"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                      <a
                        href={conn.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                      >
                        Docs
                        <ExternalLink className="size-3" />
                      </a>
                      <Button
                        type="button"
                        size="sm"
                        variant={conn.configured ? "outline" : "primary"}
                        onClick={() => openIpaasConfigureModal(conn)}
                      >
                        <Settings2 className="size-3.5" />
                        Configure
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ===================== TAB 3: LEGACY AUTOMATION RULES (PRESERVED) ===================== */}
          <TabsContent value="rules" className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs text-muted-foreground">
                Single-step IF-THIS-THEN-THAT automation rules persisted for instant trigger tests and approval escalations.
              </p>
              <Button type="button" size="sm" variant="primary" onClick={() => setIsAddRuleOpen(true)}>
                <Plus className="size-4" />
                Create Automation Rule
              </Button>
            </div>

            {rules.length === 0 ? (
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardContent className="py-10 text-center space-y-2">
                  <Zap className="size-8 mx-auto text-muted-foreground" />
                  <p className="text-sm font-semibold text-foreground">No automation rules configured</p>
                  <p className="text-xs text-muted-foreground">
                    Create a lightweight automation rule or build a multi-branch workflow in the Visual DAG Studio.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid md:grid-cols-3 gap-4">
                {rules.map((rule) => (
                  <Card
                    key={rule.id}
                    className="p-5 border border-border/80 rounded-xl bg-card space-y-4 shadow-xs flex flex-col justify-between hover:border-primary/40 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {rule.triggerEvent}
                        </Badge>
                        <Badge variant={rule.isActive ? "success" : "secondary"}>
                          {rule.isActive ? "Active Rule" : "Paused"}
                        </Badge>
                      </div>

                      <div>
                        <h3 className="font-semibold text-sm text-foreground leading-snug">
                          {rule.name}
                        </h3>
                        <div className="mt-2 p-2.5 rounded-lg border border-border/70 bg-muted/30 space-y-1 text-xs">
                          <div className="text-muted-foreground flex items-center gap-1 font-mono text-[11px]">
                            <span className="font-bold text-foreground">IF:</span> {rule.condition}
                          </div>
                          <div className="text-primary flex items-center gap-1 font-mono text-[11px]">
                            <span className="font-bold text-foreground">THEN:</span>{" "}
                            {rule.actionDescription}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-muted-foreground text-[10px]">
                          {rule.executionCount} Runs
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {rule.lastExecutedAt ? new Date(rule.lastExecutedAt).toLocaleString() : "Never executed"}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => triggerMutation.mutate(rule)}
                          className="text-emerald-600 border-emerald-600/30 hover:bg-emerald-500/10"
                          title="Simulate Event and Execute Rule"
                          disabled={triggerMutation.isPending}
                        >
                          <Play className="size-3" /> Run Test
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant={rule.isActive ? "outline" : "secondary"}
                          onClick={() =>
                            toggleMutation.mutate({ id: rule.id, isActive: !rule.isActive })
                          }
                          disabled={toggleMutation.isPending}
                        >
                          {rule.isActive ? "Pause" : "Enable"}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteMutation.mutate(rule.id)}
                          className="size-7 text-rose-600 hover:bg-rose-500/10"
                          aria-label={`Delete rule ${rule.name}`}
                          title="Delete Rule"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ===================== TAB 4: EXECUTION LOGS (PRESERVED + KEYBOARD-SCROLLABLE) ===================== */}
          <TabsContent value="logs" className="space-y-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle id="workflow-logs-heading" className="text-base font-semibold">
                  Automation Rule Execution History
                </CardTitle>
                <CardDescription className="text-xs">
                  Chronological record of triggered automation rule executions. Use arrow keys when focused on the table container to scroll horizontally.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="workflow-logs-heading"
                  className="overflow-x-auto border-t border-border/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Table className="border-0 rounded-none">
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Rule Name
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Trigger
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Target Entity Details
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Status
                        </TableHead>
                        <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                          Timestamp
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logs.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground"><EmptyState compact title="No execution logs recorded yet" description="Trigger a rule test to record an execution." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                        </TableRow>
                      ) : (
                        logs.map((log) => (
                          <TableRow key={log.id} className="hover:bg-muted/40 transition-colors">
                            <TableCell className="font-semibold text-xs">{log.ruleName}</TableCell>
                            <TableCell className="font-mono text-xs text-primary">
                              {log.triggerEvent}
                            </TableCell>
                            <TableCell className="text-xs">{log.entityDetails}</TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  log.status === "Success"
                                    ? "success"
                                    : log.status === "Failed"
                                      ? "destructive"
                                      : "info"
                                }
                              >
                                {log.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-right text-muted-foreground whitespace-nowrap">
                              {new Date(log.executedAt).toLocaleString()}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* ===================== MODAL: CREATE / EDIT VISUAL DAG ===================== */}
        <Dialog open={isDagModalOpen} onOpenChange={setIsDagModalOpen}>
          <DialogContent className="sm:max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <GitBranch className="size-5 text-primary" />
                {editingDagId ? "Edit Visual Workflow DAG" : "Create Visual Workflow DAG"}
              </DialogTitle>
              <DialogDescription>
                Configure Trigger, Condition, Action, Approval, Notification, Delay, or iPaaS Webhook nodes and wire conditional True/False edges.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveDagSubmit} className="space-y-5">
              {/* Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="dag-name">
                    DAG Name <span className="text-rose-600" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="dag-name"
                    name="name"
                    value={dagName}
                    onChange={(e) => setDagName(e.target.value)}
                    placeholder="e.g. Multi-Tier Expense Approval & Zapier Sync"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dag-trigger">Trigger Event</Label>
                  <Select value={dagTriggerEvent} onValueChange={setDagTriggerEvent}>
                    <SelectTrigger id="dag-trigger">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TRIGGER_EVENT_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                <div className="sm:col-span-3 space-y-1.5">
                  <Label htmlFor="dag-desc">Description</Label>
                  <Input
                    id="dag-desc"
                    name="description"
                    value={dagDescription}
                    onChange={(e) => setDagDescription(e.target.value)}
                    placeholder="Describe what this automated DAG orchestrates"
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/80 px-3 py-2">
                  <Label htmlFor="dag-active" className="text-xs font-semibold cursor-pointer">
                    Active
                  </Label>
                  <Switch
                    id="dag-active"
                    checked={dagIsActive}
                    onCheckedChange={setDagIsActive}
                  />
                </div>
              </div>

              {/* Nodes Builder */}
              <fieldset className="space-y-3 rounded-xl border border-border/80 p-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <legend className="text-xs font-bold uppercase tracking-wider text-foreground px-1">
                    DAG Nodes ({dagNodes.length})
                  </legend>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button type="button" size="xs" variant="outline" onClick={() => handleAddNode("condition")}>
                      <Plus className="size-3" /> Condition
                    </Button>
                    <Button type="button" size="xs" variant="outline" onClick={() => handleAddNode("action")}>
                      <Plus className="size-3" /> Action
                    </Button>
                    <Button type="button" size="xs" variant="outline" onClick={() => handleAddNode("approval")}>
                      <Plus className="size-3" /> Approval
                    </Button>
                    <Button type="button" size="xs" variant="outline" onClick={() => handleAddNode("notification")}>
                      <Plus className="size-3" /> Notify
                    </Button>
                    <Button type="button" size="xs" variant="soft" onClick={() => handleAddNode("ipaas_webhook")}>
                      <Plus className="size-3" /> iPaaS Webhook
                    </Button>
                  </div>
                </div>

                <div className="space-y-3">
                  {dagNodes.map((node, idx) => {
                    const isCycleNode = validationState.cycleNodes?.includes(node.id);
                    return (
                      <div
                        key={`${node.id}-${idx}`}
                        className={`rounded-lg border p-3 space-y-3 ${
                          isCycleNode
                            ? "border-rose-500 bg-rose-500/5"
                            : "border-border/70 bg-muted/20"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant={getNodeTypeBadgeVariant(node.type)}>{node.type}</Badge>
                            <span className="font-mono text-xs text-muted-foreground">{node.id}</span>
                            {isCycleNode && (
                              <Badge variant="destructive" className="text-[10px]">
                                In Cycle
                              </Badge>
                            )}
                          </div>
                          {node.type !== "trigger" && (
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              className="text-rose-600 hover:bg-rose-500/10"
                              onClick={() => handleRemoveNode(node.id)}
                            >
                              <Trash2 className="size-3.5" /> Remove
                            </Button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label htmlFor={`node-label-${idx}`} className="text-xs">
                              Node Label
                            </Label>
                            <Input
                              id={`node-label-${idx}`}
                              value={node.label}
                              onChange={(e) => handleUpdateNode(idx, { label: e.target.value })}
                              className="h-8 text-xs"
                            />
                          </div>

                          {node.type === "trigger" && (
                            <div className="space-y-1">
                              <Label htmlFor={`node-trig-${idx}`} className="text-xs">
                                Event Key
                              </Label>
                              <Input
                                id={`node-trig-${idx}`}
                                value={String(node.config?.triggerEvent || dagTriggerEvent)}
                                onChange={(e) =>
                                  handleUpdateNodeConfig(idx, "triggerEvent", e.target.value)
                                }
                                autoCorrect="off"
                                autoCapitalize="none"
                                spellCheck={false}
                                className="h-8 text-xs font-mono"
                              />
                            </div>
                          )}

                          {node.type === "condition" && (
                            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div className="space-y-1">
                                <Label htmlFor={`cond-field-${idx}`} className="text-xs">
                                  Field (dot-path)
                                </Label>
                                <Input
                                  id={`cond-field-${idx}`}
                                  value={String(node.config?.field ?? "")}
                                  onChange={(e) =>
                                    handleUpdateNodeConfig(idx, "field", e.target.value)
                                  }
                                  placeholder="e.g. amount or employee.role"
                                  autoCorrect="off"
                                  autoCapitalize="none"
                                  spellCheck={false}
                                  className="h-8 text-xs font-mono"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`cond-op-${idx}`} className="text-xs">
                                  Operator
                                </Label>
                                <Select
                                  value={String(node.config?.operator || "eq")}
                                  onValueChange={(v) => handleUpdateNodeConfig(idx, "operator", v)}
                                >
                                  <SelectTrigger id={`cond-op-${idx}`} className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {CONDITION_OPERATORS.map((op) => (
                                      <SelectItem key={op.value} value={op.value}>
                                        {op.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`cond-val-${idx}`} className="text-xs">
                                  Expected Value
                                </Label>
                                <Input
                                  id={`cond-val-${idx}`}
                                  value={String(node.config?.value ?? "")}
                                  onChange={(e) =>
                                    handleUpdateNodeConfig(idx, "value", e.target.value)
                                  }
                                  placeholder="e.g. 15000"
                                  className="h-8 text-xs font-mono"
                                />
                              </div>
                            </div>
                          )}

                          {node.type === "action" && (
                            <div className="space-y-1">
                              <Label htmlFor={`act-desc-${idx}`} className="text-xs">
                                Action Description
                              </Label>
                              <Input
                                id={`act-desc-${idx}`}
                                value={String(node.config?.description ?? "")}
                                onChange={(e) =>
                                  handleUpdateNodeConfig(idx, "description", e.target.value)
                                }
                                placeholder="e.g. Escalate claim to Finance Director"
                                className="h-8 text-xs"
                              />
                            </div>
                          )}

                          {node.type === "approval" && (
                            <div className="space-y-1">
                              <Label htmlFor={`appr-role-${idx}`} className="text-xs">
                                Approver Role
                              </Label>
                              <Input
                                id={`appr-role-${idx}`}
                                value={String(node.config?.approverRole ?? "MANAGER")}
                                onChange={(e) =>
                                  handleUpdateNodeConfig(idx, "approverRole", e.target.value)
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                          )}

                          {node.type === "notification" && (
                            <div className="space-y-1">
                              <Label htmlFor={`notif-rec-${idx}`} className="text-xs">
                                Recipient / Template
                              </Label>
                              <Input
                                id={`notif-rec-${idx}`}
                                value={String(node.config?.recipient ?? "hr_admin")}
                                onChange={(e) =>
                                  handleUpdateNodeConfig(idx, "recipient", e.target.value)
                                }
                                placeholder="{{employee.email}} or hr_admin"
                                className="h-8 text-xs font-mono"
                              />
                            </div>
                          )}

                          {node.type === "delay" && (
                            <div className="space-y-1">
                              <Label htmlFor={`delay-min-${idx}`} className="text-xs">
                                Delay (minutes)
                              </Label>
                              <Input
                                id={`delay-min-${idx}`}
                                type="number"
                                min={0}
                                value={Number(node.config?.durationMinutes ?? 15)}
                                onChange={(e) =>
                                  handleUpdateNodeConfig(
                                    idx,
                                    "durationMinutes",
                                    Number(e.target.value) || 0
                                  )
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                          )}

                          {node.type === "ipaas_webhook" && (
                            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <Label htmlFor={`ipaas-prov-${idx}`} className="text-xs">
                                  iPaaS Provider
                                </Label>
                                <Select
                                  value={String(node.config?.providerKey || "zapier")}
                                  onValueChange={(v) =>
                                    handleUpdateNodeConfig(idx, "providerKey", v)
                                  }
                                >
                                  <SelectTrigger id={`ipaas-prov-${idx}`} className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {IPAAS_PROVIDER_OPTIONS.map((p) => (
                                      <SelectItem key={p.value} value={p.value}>
                                        {p.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`ipaas-url-${idx}`} className="text-xs">
                                  Optional HTTPS URL Override
                                </Label>
                                <Input
                                  id={`ipaas-url-${idx}`}
                                  type="url"
                                  value={String(node.config?.webhookUrl ?? "")}
                                  onChange={(e) =>
                                    handleUpdateNodeConfig(idx, "webhookUrl", e.target.value)
                                  }
                                  placeholder="Uses configured connector URL if blank"
                                  autoCorrect="off"
                                  autoCapitalize="none"
                                  spellCheck={false}
                                  className="h-8 text-xs font-mono"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              {/* Edges Builder */}
              <fieldset className="space-y-3 rounded-xl border border-border/80 p-4">
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-xs font-bold uppercase tracking-wider text-foreground px-1">
                    Directed Edges ({dagEdges.length})
                  </legend>
                  <Button type="button" size="xs" variant="outline" onClick={handleAddEdge}>
                    <Plus className="size-3" /> Add Edge
                  </Button>
                </div>

                <div className="space-y-2">
                  {dagEdges.map((edge, idx) => (
                    <div
                      key={edge.id || `edge-${idx}`}
                      className="grid grid-cols-1 sm:grid-cols-10 gap-2 items-center rounded-lg border border-border/70 bg-muted/20 p-2"
                    >
                      <div className="sm:col-span-3">
                        <Select
                          value={edge.source}
                          onValueChange={(v) => handleUpdateEdge(idx, { source: v })}
                        >
                          <SelectTrigger className="h-8 text-xs" aria-label={`Edge ${idx + 1} source node`}>
                            <SelectValue placeholder="Source" />
                          </SelectTrigger>
                          <SelectContent>
                            {dagNodes.map((n) => (
                              <SelectItem key={n.id} value={n.id}>
                                {n.id} ({n.label})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-3">
                        <Select
                          value={edge.target}
                          onValueChange={(v) => handleUpdateEdge(idx, { target: v })}
                        >
                          <SelectTrigger className="h-8 text-xs" aria-label={`Edge ${idx + 1} target node`}>
                            <SelectValue placeholder="Target" />
                          </SelectTrigger>
                          <SelectContent>
                            {dagNodes.map((n) => (
                              <SelectItem key={n.id} value={n.id}>
                                {n.id} ({n.label})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-3">
                        <Select
                          value={String(edge.sourceHandle || "default")}
                          onValueChange={(v) =>
                            handleUpdateEdge(idx, { sourceHandle: v, label: v === "default" ? "next" : v })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs" aria-label={`Edge ${idx + 1} branch handle`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="default">Default / Next</SelectItem>
                            <SelectItem value="true">True Branch</SelectItem>
                            <SelectItem value="false">False Branch</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-8 text-rose-600 hover:bg-rose-500/10"
                          aria-label={`Remove edge ${idx + 1}`}
                          onClick={() => handleRemoveEdge(idx)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>

              {/* Validation Feedback Region */}
              <div role="status" aria-live="polite">
                {validationState.status === "valid" && validationState.result && (
                  <Alert variant="ghost-success" icon={<CheckCircle2 className="size-4" />}>
                    <AlertTitle>Valid Acyclic Graph ({validationState.result.nodeCount} nodes, {validationState.result.edgeCount} edges)</AlertTitle>
                    <AlertDescription className="space-y-1">
                      <div className="font-mono text-[11px]">
                        Topological order: {validationState.result.topologicalOrder.join(" -> ")}
                      </div>
                      {validationState.result.warnings.length > 0 && (
                        <ul className="list-disc pl-4 text-amber-700 dark:text-amber-400">
                          {validationState.result.warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                {validationState.status === "error" && (
                  <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                    <AlertTitle>
                      {validationState.errorCode === "WORKFLOW_CYCLE_DETECTED"
                        ? "Cycle Detected in Workflow DAG"
                        : "Graph Validation Failed"}
                    </AlertTitle>
                    <AlertDescription>
                      {validationState.errorMessage}
                      {validationState.cycleNodes && validationState.cycleNodes.length > 0 && (
                        <div className="mt-1 font-mono text-[11px]">
                          Involved nodes: {validationState.cycleNodes.join(", ")}
                        </div>
                      )}
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    validateDagMutation.mutate({ nodes: dagNodes, edges: dagEdges })
                  }
                  disabled={validateDagMutation.isPending}
                >
                  <ShieldCheck className="size-4" />
                  {validateDagMutation.isPending ? "Validating..." : "Validate Graph"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsDagModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saveDagMutation.isPending}>
                  {saveDagMutation.isPending ? "Saving..." : editingDagId ? "Update DAG" : "Save Workflow DAG"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ===================== MODAL: DRY-RUN SIMULATOR ===================== */}
        <Dialog open={Boolean(simDag)} onOpenChange={(o) => !o && setSimDag(null)}>
          <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FlaskConical className="size-5 text-primary" />
                Dry-Run Simulator: {simDag?.name}
              </DialogTitle>
              <DialogDescription>
                Supply a JSON trigger payload to simulate conditional branch routing and inspect signed HMAC-SHA256 webhook previews without dispatching live HTTP requests.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sim-payload">Trigger Payload (JSON)</Label>
                <Textarea
                  id="sim-payload"
                  rows={6}
                  value={simPayloadText}
                  onChange={(e) => {
                    setSimPayloadText(e.target.value);
                    if (simPayloadError) setSimPayloadError(null);
                  }}
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  aria-invalid={Boolean(simPayloadError)}
                  aria-describedby={simPayloadError ? "sim-payload-error" : undefined}
                  className="font-mono text-xs"
                />
                {simPayloadError && (
                  <p id="sim-payload-error" className="text-xs text-rose-600 font-medium">
                    {simPayloadError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={runDagMutation.isPending}
                  onClick={() => handleRunSimulation(true)}
                >
                  <FlaskConical className="size-4" />
                  {runDagMutation.isPending ? "Simulating..." : "Run Dry-Run Simulation"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={runDagMutation.isPending}
                  onClick={() => handleRunSimulation(false)}
                >
                  <Play className="size-4" />
                  Execute Live
                </Button>
              </div>

              {simResult && (
                <div className="space-y-3 pt-2 border-t border-border/70" role="status" aria-live="polite">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        variant={
                          simResult.status === "failed"
                            ? "destructive"
                            : simResult.dryRun
                              ? "info"
                              : "success"
                        }
                      >
                        {simResult.dryRun ? "Simulated" : simResult.status}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {simResult.executedNodeIds?.length || 0} executed,{" "}
                        {simResult.skippedNodeIds?.length || 0} skipped,{" "}
                        {simResult.failedNodeIds?.length || 0} failed ({simResult.durationMs}ms)
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {simResult.id}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {(simResult.steps || []).map((step) => {
                      const out = step.output || {};
                      const signature = typeof out.signature === "string" ? out.signature : null;
                      const signatureHeader =
                        typeof out.signatureHeader === "string" ? out.signatureHeader : null;
                      const targetUrl = typeof out.targetUrl === "string" ? out.targetUrl : null;
                      const signingSecretMasked =
                        typeof out.signingSecretMasked === "string" ? out.signingSecretMasked : null;

                      return (
                        <div
                          key={step.nodeId}
                          className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              {step.status === "failed" ? (
                                <XCircle className="size-4 text-rose-600 shrink-0" />
                              ) : step.status === "skipped" ? (
                                <SkipForward className="size-4 text-muted-foreground shrink-0" />
                              ) : (
                                <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                              )}
                              <span className="font-semibold text-foreground">{step.label}</span>
                              <Badge variant={getNodeTypeBadgeVariant(step.nodeType)} className="text-[10px]">
                                {step.nodeType}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {step.branchTaken && (
                                <Badge variant={step.branchTaken === "true" ? "success" : "warning"}>
                                  Branch: {step.branchTaken}
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-[10px]">
                                {step.status} ({step.durationMs}ms)
                              </Badge>
                            </div>
                          </div>

                          {step.reason && (
                            <p className="text-[11px] text-muted-foreground">
                              Skipped reason: <span className="font-mono">{step.reason}</span>
                            </p>
                          )}

                          {step.error && (
                            <p className="text-[11px] text-rose-600 font-medium">{step.error}</p>
                          )}

                          {signature && (
                            <div className="rounded-md border border-primary/20 bg-primary/5 p-2.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
                                  <Lock className="size-3" /> HMAC-SHA256 Signature Preview
                                </span>
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => copyToClipboard(signature, "HMAC signature")}
                                >
                                  <Copy className="size-3" /> Copy
                                </Button>
                              </div>
                              {targetUrl && (
                                <div className="text-[11px] font-mono text-muted-foreground truncate">
                                  Target: {targetUrl}
                                </div>
                              )}
                              <div className="text-[11px] font-mono break-all text-foreground">
                                {signatureHeader || "X-MasterHRMS-Signature"}: {signature}
                              </div>
                              {signingSecretMasked && (
                                <div className="text-[10px] font-mono text-muted-foreground">
                                  Signing key: {signingSecretMasked}
                                </div>
                              )}
                            </div>
                          )}

                          {step.nodeType === "condition" && Array.isArray(out.evaluations) && (
                            <div className="space-y-1">
                              {(out.evaluations as Array<Record<string, unknown>>).map((ev, i) => (
                                <div
                                  key={i}
                                  className="font-mono text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap"
                                >
                                  <span>
                                    {String(ev.field)} {String(ev.operator)}{" "}
                                    {JSON.stringify(ev.expected)}
                                  </span>
                                  <span>(actual: {JSON.stringify(ev.actual)})</span>
                                  <Badge variant={ev.matched ? "success" : "secondary"} className="text-[10px]">
                                    {ev.matched ? "Matched" : "Unmatched"}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {simRuns.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-border/70">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Recent Runs ({simRuns.length})
                  </h3>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {simRuns.map((run) => (
                      <div
                        key={run.id}
                        className="flex items-center justify-between gap-2 text-xs rounded-md border border-border/60 px-2.5 py-1.5 bg-muted/20"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge variant={run.status === "failed" ? "destructive" : run.dryRun ? "info" : "success"} className="text-[10px]">
                            {run.dryRun ? "Dry-Run" : run.status}
                          </Badge>
                          <span className="font-mono text-[11px] truncate">{run.id}</span>
                        </div>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          {new Date(run.startedAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSimDag(null)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ===================== MODAL: DELETE DAG CONFIRMATION ===================== */}
        <Dialog
          open={Boolean(deleteDagTarget)}
          onOpenChange={(o) => !o && setDeleteDagTarget(null)}
        >
          <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
            <DialogHeader>
              <DialogTitle>Delete Workflow DAG</DialogTitle>
              <DialogDescription>
                Are you sure you want to permanently delete{" "}
                <span className="font-semibold text-foreground">{deleteDagTarget?.name}</span>?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                autoFocus
                onClick={() => setDeleteDagTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteDagMutation.isPending}
                onClick={() => deleteDagTarget && deleteDagMutation.mutate(deleteDagTarget.id)}
              >
                {deleteDagMutation.isPending ? "Deleting..." : "Delete DAG"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ===================== MODAL: CONFIGURE iPaaS CONNECTOR ===================== */}
        <Dialog
          open={Boolean(configConnector)}
          onOpenChange={(o) => {
            if (!o) {
              setConfigConnector(null);
              setIpaasSigningSecret("");
              setIpaasApiKey("");
              setShowSigningSecret(false);
              setShowApiKey(false);
            }
          }}
        >
          <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Webhook className="size-5 text-primary" />
                Configure {configConnector?.name}
              </DialogTitle>
              <DialogDescription>
                Store your outbound webhook URL and encrypted HMAC/API secrets in the tenant Vault.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveIpaasSubmit} className="space-y-4">
              <Alert variant="ghost-info" icon={<ShieldCheck className="size-4" />}>
                <AlertTitle>SSRF-Safe HTTPS URL Required</AlertTitle>
                <AlertDescription>
                  Only public HTTPS webhook endpoints are accepted. Loopback, RFC-1918 private networks, link-local, and cloud metadata addresses are blocked automatically.
                </AlertDescription>
              </Alert>

              <div className="flex items-center justify-between rounded-lg border border-border/80 px-3 py-2.5">
                <div>
                  <Label htmlFor="ipaas-enabled" className="text-xs font-semibold cursor-pointer">
                    Connector Enabled
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Allow DAG webhook nodes to dispatch to this provider.
                  </p>
                </div>
                <Switch
                  id="ipaas-enabled"
                  checked={ipaasEnabled}
                  onCheckedChange={setIpaasEnabled}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ipaas-name">Connector Display Name</Label>
                <Input
                  id="ipaas-name"
                  name="name"
                  value={ipaasName}
                  onChange={(e) => setIpaasName(e.target.value)}
                  placeholder={configConnector?.name}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ipaas-url">
                  Webhook Endpoint URL (HTTPS) <span className="text-rose-600" aria-hidden="true">*</span>
                </Label>
                <Input
                  id="ipaas-url"
                  name="webhookUrl"
                  type="url"
                  value={ipaasWebhookUrl}
                  onChange={(e) => setIpaasWebhookUrl(e.target.value)}
                  placeholder="https://hooks.example.com/catch/..."
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ipaas-sig-header">HMAC Signature Header</Label>
                <Input
                  id="ipaas-sig-header"
                  name="signatureHeader"
                  value={ipaasSignatureHeader}
                  onChange={(e) => setIpaasSignatureHeader(e.target.value)}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="font-mono text-xs"
                />
              </div>

              {/* Masked Signing Secret with Reveal Toggle */}
              <div className="space-y-1.5">
                <Label htmlFor="ipaas-signing-secret">HMAC Signing Secret</Label>
                <div className="relative">
                  <Input
                    id="ipaas-signing-secret"
                    name="signingSecret"
                    type={showSigningSecret ? "text" : "password"}
                    value={ipaasSigningSecret}
                    onChange={(e) => setIpaasSigningSecret(e.target.value)}
                    placeholder={
                      configConnector?.hasSigningSecret
                        ? `Stored: ${configConnector.signingSecretMasked} (leave blank to keep)`
                        : "whsec_... (leave blank to auto-generate)"
                    }
                    autoComplete="new-password"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-describedby="ipaas-signing-secret-hint"
                    className="pr-10 font-mono text-xs"
                  />
                  <button
                    type="button"
                    aria-pressed={showSigningSecret}
                    aria-label={
                      showSigningSecret ? "Hide HMAC signing secret" : "Show HMAC signing secret"
                    }
                    onClick={() => setShowSigningSecret((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showSigningSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <p id="ipaas-signing-secret-hint" className="text-[11px] text-muted-foreground">
                  Encrypted in AES-256-GCM Vault. Leave blank to preserve the existing secret or auto-generate a secure key.
                </p>
              </div>

              {/* Masked API Key with Reveal Toggle */}
              <div className="space-y-1.5">
                <Label htmlFor="ipaas-api-key">API / Bearer Key (Optional)</Label>
                <div className="relative">
                  <Input
                    id="ipaas-api-key"
                    name="apiKey"
                    type={showApiKey ? "text" : "password"}
                    value={ipaasApiKey}
                    onChange={(e) => setIpaasApiKey(e.target.value)}
                    placeholder={
                      configConnector?.hasApiKey
                        ? `Stored: ${configConnector.apiKeyMasked} (leave blank to keep)`
                        : "Optional Authorization bearer token"
                    }
                    autoComplete="new-password"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pr-10 font-mono text-xs"
                  />
                  <button
                    type="button"
                    aria-pressed={showApiKey}
                    aria-label={showApiKey ? "Hide API key" : "Show API key"}
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showApiKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {/* Custom Headers */}
              <fieldset className="space-y-2 rounded-lg border border-border/70 p-3">
                <div className="flex items-center justify-between">
                  <legend className="text-xs font-semibold text-foreground px-1">
                    Custom Headers
                  </legend>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setIpaasHeaders((prev) => [...prev, { key: "", value: "" }])}
                  >
                    <Plus className="size-3" /> Add Header
                  </Button>
                </div>
                {ipaasHeaders.map((hdr, idx) => (
                  <div key={idx} className="grid grid-cols-11 gap-2 items-center">
                    <Input
                      value={hdr.key}
                      onChange={(e) =>
                        setIpaasHeaders((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, key: e.target.value } : row))
                        )
                      }
                      placeholder="X-Header-Name"
                      aria-label={`Custom header ${idx + 1} name`}
                      className="col-span-5 h-8 text-xs font-mono"
                    />
                    <Input
                      value={hdr.value}
                      onChange={(e) =>
                        setIpaasHeaders((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, value: e.target.value } : row))
                        )
                      }
                      placeholder="value"
                      aria-label={`Custom header ${idx + 1} value`}
                      className="col-span-5 h-8 text-xs font-mono"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="col-span-1 size-8 text-rose-600"
                      aria-label={`Remove header ${idx + 1}`}
                      onClick={() =>
                        setIpaasHeaders((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </fieldset>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfigConnector(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saveIpaasMutation.isPending}>
                  {saveIpaasMutation.isPending ? "Encrypting & Saving..." : "Save Connector"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ===================== MODAL: CREATE LEGACY RULE (PRESERVED) ===================== */}
        <Dialog open={isAddRuleOpen} onOpenChange={setIsAddRuleOpen}>
          <DialogContent className="sm:max-w-md overscroll-contain">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Workflow className="size-5 text-primary" /> Create Automation Workflow Rule
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreateRule} className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label htmlFor="rule-name" className="text-xs font-semibold">
                  Rule Title <span className="text-rose-600" aria-hidden="true">*</span>
                </Label>
                <Input
                  id="rule-name"
                  name="name"
                  value={ruleForm.name}
                  onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                  placeholder="e.g. Auto-Notify Finance on High Expense"
                  required
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="rule-trigger" className="text-xs font-semibold">
                  Trigger Event
                </Label>
                <Select
                  value={ruleForm.triggerEvent}
                  onValueChange={(v) =>
                    setRuleForm({
                      ...ruleForm,
                      triggerEvent: v as AutomationRule["triggerEvent"],
                    })
                  }
                >
                  <SelectTrigger id="rule-trigger" className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expense_submitted">On Expense Claim Submitted</SelectItem>
                    <SelectItem value="leave_submitted">On Leave Request Filed</SelectItem>
                    <SelectItem value="candidate_hired">On Candidate Marked Hired</SelectItem>
                    <SelectItem value="ticket_created">On Support Ticket Created</SelectItem>
                    <SelectItem value="resignation_filed">On Resignation Submitted</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="rule-condition" className="text-xs font-semibold">
                  Condition Logic
                </Label>
                <Input
                  id="rule-condition"
                  name="condition"
                  value={ruleForm.condition}
                  onChange={(e) => setRuleForm({ ...ruleForm, condition: e.target.value })}
                  placeholder="e.g. Amount > 20,000 or Days > 5"
                  className="text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="rule-action" className="text-xs font-semibold">
                  Action to Execute
                </Label>
                <Select
                  value={ruleForm.actionType}
                  onValueChange={(v) =>
                    setRuleForm({
                      ...ruleForm,
                      actionType: v as AutomationRule["actionType"],
                    })
                  }
                >
                  <SelectTrigger id="rule-action" className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="escalate_to_director">
                      Escalate for Multi-Level Sign-off
                    </SelectItem>
                    <SelectItem value="send_slack_alert">
                      Send Instant Slack / Webhook Alert
                    </SelectItem>
                    <SelectItem value="create_it_ticket">
                      Auto-Create IT Provisioning Ticket
                    </SelectItem>
                    <SelectItem value="auto_issue_certificate">
                      Auto-Issue Verifiable Certificate
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="rule-action-desc" className="text-xs font-semibold">
                  Action Description
                </Label>
                <Input
                  id="rule-action-desc"
                  name="actionDescription"
                  value={ruleForm.actionDescription}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, actionDescription: e.target.value })
                  }
                  placeholder="Describe the action taken when triggered"
                  className="text-xs"
                />
              </div>

              <DialogFooter className="mt-2">
                <Button type="button" variant="outline" onClick={() => setIsAddRuleOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Saving..." : "Save & Activate Rule"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </PlanGuard>
  );
}

export default WorkflowsPage;
