export type ConsoleTab = "console" | "compare" | "explorer";

export interface HindsightHealth {
  connected: boolean;
  configured?: boolean;
  base_url: string;
  mode: "cloud" | "local";
  bank_id: string;
  error?: string;
}

export interface HealthResponse {
  status: string;
  hindsight: HindsightHealth;
  groq: {
    configured: boolean;
    primary_model: string;
    fallback_model: string;
  };
  bank_id: string;
}

export interface SuggestedResolution {
  root_cause: string;
  resolution_steps: string;
  failed_attempts: string;
}

export interface DemoScenario {
  id: string;
  label: string;
  badge: string;
  description: string;
  alert_title: string;
  service: string;
  error_log: string;
  suggested_resolution: SuggestedResolution | null;
}

export interface RemediationStep {
  step: number;
  description: string;
  command: string;
}

export type Severity = "CRITICAL" | "HIGH" | "MEDIUM";

export interface Diagnosis {
  probable_root_cause: string;
  confidence_score: number;
  severity: Severity;
  diagnosis_summary: string;
  affected_chain: string[];
  estimated_mttr_minutes: number;
  memory_impact_note: string;
  remediation_steps: RemediationStep[];
  do_not_do_warnings: string[];
  linked_past_incidents: string[];
  model_used: string;
  latency_ms: number;
}

export interface RecalledMemory {
  id: string;
  text: string;
  fact_type: string;
  entities: string[];
  score: number | null;
  timestamp: string | null;
}

export interface MemoryEvent {
  operation: "RECALL" | "REFLECT" | "RETAIN";
  latency_ms: number;
  status: "success" | "error" | "partial";
  detail: string;
  bank_id: string;
  timestamp: string;
}

export interface TriageResponse {
  diagnosis: Diagnosis;
  use_memory: boolean;
  bank_id: string;
  recalled_memories: RecalledMemory[];
  reflection_summary: string;
  memory_events: MemoryEvent[];
  hindsight_error: string | null;
}

export interface CompareResponse {
  baseline: Diagnosis;
  memory_enabled: Diagnosis;
  bank_id: string;
  recalled_memories: RecalledMemory[];
  reflection_summary: string;
  memory_events: MemoryEvent[];
  hindsight_error: string | null;
}

export interface ResolveResponse {
  status: string;
  memory_preview: string;
  bank_id: string;
  latency_ms: number;
  event: MemoryEvent;
}

export interface SessionHistoryItem {
  id: string;
  kind: "triage" | "resolve";
  service: string;
  alert_title: string;
  use_memory: boolean;
  bank_id: string;
  severity: Severity | null;
  confidence_score: number | null;
  probable_root_cause: string | null;
  recalled_count: number;
  timestamp: string;
}
