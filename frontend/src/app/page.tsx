"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Info, Sparkles } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { PipelineStepper } from "@/components/PipelineStepper";
import { IncidentTriagePanel } from "@/components/IncidentTriagePanel";
import { MemoryInspectorPanel } from "@/components/MemoryInspectorPanel";
import { CompareView } from "@/components/CompareView";
import { MemoryExplorerView } from "@/components/MemoryExplorerView";
import {
  CompareResponse,
  ConsoleTab,
  DemoScenario,
  HealthResponse,
  MemoryEvent,
  RecalledMemory,
  ResolveResponse,
  SessionHistoryItem,
  TriageResponse,
} from "@/lib/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "";

export default function SentinelMemConsole() {
  const [activeTab, setActiveTab] = useState<ConsoleTab>("console");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [scenarios, setScenarios] = useState<DemoScenario[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>("");

  const [useMemory, setUseMemory] = useState<boolean>(true);
  const [service, setService] = useState<string>("postgres-primary");
  const [alertTitle, setAlertTitle] = useState<string>(
    "FATAL: remaining connection slots reserved"
  );
  const [errorLog, setErrorLog] = useState<string>(
    "2026-12-16 14:22:09 UTC [4821] FATAL: remaining connection slots are reserved for non-replication superuser connections | Active connections: 100/100 | Top client: 10.24.18.92 (idle in transaction: 14m)"
  );

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [triageResult, setTriageResult] = useState<TriageResponse | null>(null);
  const [triageError, setTriageError] = useState<string | null>(null);

  const [recalledMemories, setRecalledMemories] = useState<RecalledMemory[]>([]);
  const [reflectionSummary, setReflectionSummary] = useState<string>("");
  const [memoryEvents, setMemoryEvents] = useState<MemoryEvent[]>([]);
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryItem[]>([]);

  const [rootCauseInput, setRootCauseInput] = useState<string>("");
  const [resolutionStepsInput, setResolutionStepsInput] = useState<string>("");
  const [failedAttemptsInput, setFailedAttemptsInput] = useState<string>("");
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [resolveExpanded, setResolveExpanded] = useState<boolean>(false);
  const [resolveSuccess, setResolveSuccess] = useState<{
    preview: string;
    latencyMs: number;
    bankId: string;
  } | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const [isComparing, setIsComparing] = useState<boolean>(false);
  const [compareResult, setCompareResult] = useState<CompareResponse | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  const [isSeeding, setIsSeeding] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [bannerMessage, setBannerMessage] = useState<{
    type: "info" | "success" | "error";
    text: string;
  } | null>(null);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      if (res.ok) {
        const data: HealthResponse = await res.json();
        setHealth(data);
      }
    } catch {
      setHealth(null);
    }
  }, []);

  const fetchScenarios = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/scenarios`);
      if (res.ok) {
        const data = await res.json();
        setScenarios(data.scenarios || []);
      }
    } catch {
      // ignore if backend not started yet
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/history`);
      if (res.ok) {
        const data = await res.json();
        setSessionHistory(data.history || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    fetchScenarios();
    fetchHistory();
    const timer = setInterval(fetchHealth, 15000);
    return () => clearInterval(timer);
  }, [fetchHealth, fetchScenarios, fetchHistory]);

  const handleSelectScenario = (id: string) => {
    setSelectedScenarioId(id);
    setResolveSuccess(null);
    setResolveError(null);
    setTriageError(null);
    setCompareError(null);

    const found = scenarios.find((s) => s.id === id);
    if (!found) return;

    setService(found.service);
    setAlertTitle(found.alert_title);
    setErrorLog(found.error_log);

    if (found.suggested_resolution) {
      setRootCauseInput(found.suggested_resolution.root_cause);
      setResolutionStepsInput(found.suggested_resolution.resolution_steps);
      setFailedAttemptsInput(found.suggested_resolution.failed_attempts);
      setResolveExpanded(true);
    } else {
      setRootCauseInput("");
      setResolutionStepsInput("");
      setFailedAttemptsInput("");
      setResolveExpanded(false);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAnalyzing(true);
    setTriageError(null);
    setResolveSuccess(null);

    try {
      const res = await fetch(`${API_BASE}/api/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alert_title: alertTitle,
          service,
          error_log: errorLog,
          use_memory: useMemory,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `HTTP ${res.status}`);
      }

      const typed = data as TriageResponse;
      setTriageResult(typed);
      setRecalledMemories(typed.recalled_memories || []);
      setReflectionSummary(typed.reflection_summary || "");
      if (typed.memory_events && typed.memory_events.length > 0) {
        setMemoryEvents((prev) => [...typed.memory_events, ...prev].slice(0, 30));
      }

      if (!rootCauseInput.trim() && typed.diagnosis.probable_root_cause) {
        setRootCauseInput(typed.diagnosis.probable_root_cause);
      }
      if (
        !resolutionStepsInput.trim() &&
        typed.diagnosis.remediation_steps.length > 0
      ) {
        setResolutionStepsInput(
          typed.diagnosis.remediation_steps
            .map(
              (s, idx) =>
                `${s.step || idx + 1}. ${s.description}${s.command ? `: ${s.command}` : ""}`
            )
            .join("\n")
        );
      }

      await fetchHistory();
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : "Failed to analyze incident.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsResolving(true);
    setResolveError(null);
    setResolveSuccess(null);

    try {
      const res = await fetch(`${API_BASE}/api/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alert_title: alertTitle,
          service,
          error_log: errorLog,
          root_cause: rootCauseInput,
          resolution_steps: resolutionStepsInput,
          failed_attempts: failedAttemptsInput,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `HTTP ${res.status}`);
      }

      const typed = data as ResolveResponse;
      setResolveSuccess({
        preview: typed.memory_preview,
        latencyMs: typed.latency_ms,
        bankId: typed.bank_id,
      });
      if (typed.event) {
        setMemoryEvents((prev) => [typed.event, ...prev].slice(0, 30));
      }
      await fetchHistory();
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : "Failed to commit resolution.");
    } finally {
      setIsResolving(false);
    }
  };

  const handleRunCompare = async () => {
    setIsComparing(true);
    setCompareError(null);
    try {
      const res = await fetch(`${API_BASE}/api/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alert_title: alertTitle,
          service,
          error_log: errorLog,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `HTTP ${res.status}`);
      }
      const typed = data as CompareResponse;
      setCompareResult(typed);
      setRecalledMemories(typed.recalled_memories || []);
      setReflectionSummary(typed.reflection_summary || "");
      if (typed.memory_events?.length) {
        setMemoryEvents((prev) => [...typed.memory_events, ...prev].slice(0, 30));
      }
    } catch (err) {
      setCompareError(
        err instanceof Error ? err.message : "Failed to run side-by-side comparison."
      );
    } finally {
      setIsComparing(false);
    }
  };

  const handleSeed = async () => {
    setIsSeeding(true);
    setBannerMessage(null);
    try {
      const res = await fetch(`${API_BASE}/api/seed`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `HTTP ${res.status}`);
      }
      if (data.event) {
        setMemoryEvents((prev) => [data.event, ...prev].slice(0, 30));
      }
      setBannerMessage({
        type: "success",
        text: `Seeded ${data.retained_count}/${data.total_incidents} historical production incidents into bank '${data.bank_id}' in ${data.total_latency_ms}ms.`,
      });
    } catch (err) {
      setBannerMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to seed historical incidents.",
      });
    } finally {
      setIsSeeding(false);
    }
  };

  const handleResetDemo = async () => {
    setIsResetting(true);
    setBannerMessage(null);
    try {
      const res = await fetch(`${API_BASE}/api/reset-demo`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `HTTP ${res.status}`);
      }
      setTriageResult(null);
      setCompareResult(null);
      setRecalledMemories([]);
      setReflectionSummary("");
      setMemoryEvents([]);
      setSessionHistory([]);
      setResolveSuccess(null);
      setResolveError(null);
      await fetchHealth();
      setBannerMessage({
        type: "info",
        text: data.message || `Switched to fresh demo bank '${data.bank_id}'.`,
      });
    } catch (err) {
      setBannerMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to reset demo bank.",
      });
    } finally {
      setIsResetting(false);
    }
  };

  const activeScenario = scenarios.find((s) => s.id === selectedScenarioId);

  return (
    <div className="min-h-screen bg-transparent text-zinc-100">
      <TopBar
        health={health}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        useMemory={useMemory}
        onToggleMemory={setUseMemory}
        onSeed={handleSeed}
        isSeeding={isSeeding}
        onResetDemo={handleResetDemo}
        isResetting={isResetting}
      />

      <main className="mx-auto max-w-7xl px-5 py-5">
        {/* Status / Action Banner */}
        {bannerMessage && (
          <div
            role="status"
            className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs animate-fade-in ${
              bannerMessage.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-200"
                : bannerMessage.type === "error"
                ? "border-rose-500/30 bg-rose-500/[0.07] text-rose-200"
                : "border-amber-500/30 bg-amber-500/[0.07] text-amber-200"
            }`}
          >
            <div className="flex items-center gap-2">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>{bannerMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="shrink-0 text-[11px] opacity-60 transition hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === "console" && (
          <>
            {/* Active Demo Scenario Callout */}
            {activeScenario && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.05] px-4 py-2.5 text-xs animate-fade-in">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-amber-200">{activeScenario.label}</span>
                  <span className="ui-badge ui-badge-warning">{activeScenario.badge}</span>
                  <span className="text-amber-100/70">{activeScenario.description}</span>
                </div>
              </div>
            )}

            {/* Dynamic 3-Stage Execution Pipeline */}
            <PipelineStepper
              useMemory={useMemory}
              isAnalyzing={isAnalyzing}
              triageResult={triageResult}
            />

            {/* Incident Commander Console: 55% triage / 45% memory inspector */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[55fr_45fr]">
              <div className="min-w-0">
                <IncidentTriagePanel
                  scenarios={scenarios}
                  selectedScenarioId={selectedScenarioId}
                  onSelectScenario={handleSelectScenario}
                  service={service}
                  onServiceChange={setService}
                  alertTitle={alertTitle}
                  onAlertTitleChange={setAlertTitle}
                  errorLog={errorLog}
                  onErrorLogChange={setErrorLog}
                  useMemory={useMemory}
                  onAnalyze={handleAnalyze}
                  isAnalyzing={isAnalyzing}
                  triageResult={triageResult}
                  triageError={triageError}
                  rootCauseInput={rootCauseInput}
                  onRootCauseInputChange={setRootCauseInput}
                  resolutionStepsInput={resolutionStepsInput}
                  onResolutionStepsInputChange={setResolutionStepsInput}
                  failedAttemptsInput={failedAttemptsInput}
                  onFailedAttemptsInputChange={setFailedAttemptsInput}
                  onResolve={handleResolve}
                  isResolving={isResolving}
                  resolveSuccess={resolveSuccess}
                  resolveError={resolveError}
                  resolveExpanded={resolveExpanded}
                  onToggleResolveExpanded={setResolveExpanded}
                />
              </div>

              <div className="min-w-0">
                <MemoryInspectorPanel
                  useMemory={useMemory}
                  recalledMemories={recalledMemories}
                  reflectionSummary={reflectionSummary}
                  memoryEvents={memoryEvents}
                  sessionHistory={sessionHistory}
                  isAnalyzing={isAnalyzing}
                />
              </div>
            </div>
          </>
        )}

        {activeTab === "compare" && (
          <CompareView
            scenarios={scenarios}
            selectedScenarioId={selectedScenarioId}
            onSelectScenario={handleSelectScenario}
            service={service}
            alertTitle={alertTitle}
            errorLog={errorLog}
            onRunCompare={handleRunCompare}
            isComparing={isComparing}
            compareResult={compareResult}
            compareError={compareError}
          />
        )}

        {activeTab === "explorer" && (
          <MemoryExplorerView
            apiBase={API_BASE}
            bankId={health?.bank_id || "prod-incident-memory"}
            onMemoryEvent={(ev) =>
              setMemoryEvents((prev) => [ev, ...prev].slice(0, 30))
            }
          />
        )}
      </main>
    </div>
  );
}
