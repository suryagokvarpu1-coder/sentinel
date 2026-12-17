"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  GitBranch,
  Loader2,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";
import { DemoScenario, Diagnosis, TriageResponse } from "@/lib/types";

const PRESET_SERVICES = [
  "postgres-primary",
  "checkout-service",
  "auth-gateway",
  "redis-cache",
  "analytics-worker",
  "product-catalog-service",
  "order-api",
  "kafka-fraud-pipeline",
  "pdf-renderer",
  "search-api",
  "coredns",
  "user-session-service",
];

interface IncidentTriagePanelProps {
  scenarios: DemoScenario[];
  selectedScenarioId: string;
  onSelectScenario: (id: string) => void;
  service: string;
  onServiceChange: (val: string) => void;
  alertTitle: string;
  onAlertTitleChange: (val: string) => void;
  errorLog: string;
  onErrorLogChange: (val: string) => void;
  useMemory: boolean;
  onAnalyze: (e: React.FormEvent) => void;
  isAnalyzing: boolean;
  triageResult: TriageResponse | null;
  triageError: string | null;
  rootCauseInput: string;
  onRootCauseInputChange: (val: string) => void;
  resolutionStepsInput: string;
  onResolutionStepsInputChange: (val: string) => void;
  failedAttemptsInput: string;
  onFailedAttemptsInputChange: (val: string) => void;
  onResolve: (e: React.FormEvent) => void;
  isResolving: boolean;
  resolveSuccess: { preview: string; latencyMs: number; bankId: string } | null;
  resolveError: string | null;
  resolveExpanded: boolean;
  onToggleResolveExpanded: (next: boolean) => void;
}

function severityClass(severity: Diagnosis["severity"]): string {
  if (severity === "CRITICAL") return "ui-badge-danger";
  if (severity === "HIGH") return "ui-badge-warning";
  return "ui-badge-success";
}

export function IncidentTriagePanel({
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  service,
  onServiceChange,
  alertTitle,
  onAlertTitleChange,
  errorLog,
  onErrorLogChange,
  useMemory,
  onAnalyze,
  isAnalyzing,
  triageResult,
  triageError,
  rootCauseInput,
  onRootCauseInputChange,
  resolutionStepsInput,
  onResolutionStepsInputChange,
  failedAttemptsInput,
  onFailedAttemptsInputChange,
  onResolve,
  isResolving,
  resolveSuccess,
  resolveError,
  resolveExpanded,
  onToggleResolveExpanded,
}: IncidentTriagePanelProps) {
  const [copiedStep, setCopiedStep] = useState<number | null>(null);

  const handleCopy = async (text: string, step: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStep(step);
      setTimeout(() => setCopiedStep(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const diagnosis = triageResult?.diagnosis;
  const rawConfidence = diagnosis?.confidence_score ?? 0;
  const confidencePct = Math.round(rawConfidence <= 1 ? rawConfidence * 100 : rawConfidence);

  return (
    <div className="flex flex-col gap-4">
      {/* Incident Intake */}
      <section className="ui-panel ui-panel-pad">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-amber-400" />
            <h2 className="ui-section-title">Incident Intake</h2>
          </div>
          <span
            className={`ui-badge ${useMemory ? "ui-badge-success" : "ui-badge-danger"}`}
          >
            {useMemory ? "Hindsight Recall + Reflect" : "Stateless Baseline"}
          </span>
        </div>

        {/* Quick Demo Scenario Pills */}
        {scenarios.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-zinc-500">Presets:</span>
            {scenarios.map((sc) => {
              const active = selectedScenarioId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScenario(sc.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? "border-amber-500/45 bg-amber-500/15 text-amber-200"
                      : "border-[#272a30] bg-[#1b1e23] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                  }`}
                >
                  {sc.label}
                </button>
              );
            })}
          </div>
        )}

        <form onSubmit={onAnalyze} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="incident-service" className="ui-label">
                Service
              </label>
              <input
                id="incident-service"
                list="sentinel-services"
                value={service}
                onChange={(e) => onServiceChange(e.target.value)}
                placeholder="e.g. checkout-service"
                required
                className="ui-input ui-input-mono"
              />
              <datalist id="sentinel-services">
                {PRESET_SERVICES.map((svc) => (
                  <option key={svc} value={svc} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="incident-alert-title" className="ui-label">
                Alert Title
              </label>
              <input
                id="incident-alert-title"
                type="text"
                value={alertTitle}
                onChange={(e) => onAlertTitleChange(e.target.value)}
                placeholder="e.g. 504 Gateway Timeout on POST /api/v1/orders"
                required
                className="ui-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="incident-error-log" className="ui-label">
              Stack Trace / Error Log
            </label>
            <textarea
              id="incident-error-log"
              rows={4}
              value={errorLog}
              onChange={(e) => onErrorLogChange(e.target.value)}
              placeholder="Paste production logs, stack traces, or alert payload..."
              required
              className="ui-input ui-input-mono"
            />
          </div>

          <button type="submit" disabled={isAnalyzing} className="ui-btn ui-btn-primary w-full">
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing Incident...</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Run Incident Triage</span>
              </>
            )}
          </button>
        </form>

        {triageError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold text-rose-100">Triage request failed</p>
              <p className="mt-0.5 text-rose-200/80">{triageError}</p>
            </div>
          </div>
        )}
      </section>

      {/* AI Diagnosis */}
      {diagnosis && (
        <section className="ui-panel ui-panel-pad animate-fade-in">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#272a30] pb-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Cpu className="h-4 w-4 text-amber-400" />
              <h2 className="ui-section-title">AI Diagnosis</h2>
              <span className={`ui-badge ${severityClass(diagnosis.severity)}`}>
                {diagnosis.severity}
              </span>
              <span className="ui-badge ui-mono">
                <Clock className="h-3 w-3 text-zinc-400" />~{diagnosis.estimated_mttr_minutes}m MTTR
              </span>
            </div>

            <span className="ui-mono text-[11px] text-zinc-500">
              {diagnosis.model_used} · {diagnosis.latency_ms}ms
            </span>
          </div>

          {/* Confidence Meter */}
          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">Diagnosis Confidence</span>
              <span className="ui-mono font-semibold text-zinc-200">{confidencePct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1b1e23]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  confidencePct >= 80
                    ? "bg-emerald-500"
                    : confidencePct >= 55
                    ? "bg-amber-500"
                    : "bg-rose-500"
                }`}
                style={{ width: `${confidencePct}%` }}
              />
            </div>
          </div>

          {triageResult?.hindsight_error && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <strong>Hindsight notice:</strong> {triageResult.hindsight_error}
            </div>
          )}

          {/* Probable Root Cause */}
          <div className="ui-inset p-4">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Probable Root Cause</span>
            </div>
            <p className="text-sm font-medium leading-relaxed text-zinc-100">
              {diagnosis.probable_root_cause}
            </p>
            {diagnosis.diagnosis_summary && (
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                {diagnosis.diagnosis_summary}
              </p>
            )}
            {diagnosis.memory_impact_note && (
              <p className="mt-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-2.5 py-1.5 text-[11px] text-emerald-200/90">
                <strong>Memory Impact:</strong> {diagnosis.memory_impact_note}
              </p>
            )}

            {/* Blast-Radius / Service Dependency Chain */}
            {diagnosis.affected_chain && diagnosis.affected_chain.length > 0 && (
              <div className="mt-3.5 border-t border-[#1e2126] pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  <GitBranch className="h-3 w-3 text-amber-400" />
                  <span>Blast-Radius Dependency Chain</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {diagnosis.affected_chain.map((node, idx) => {
                    const isRoot = idx === diagnosis.affected_chain.length - 1;
                    return (
                      <React.Fragment key={`${node}-${idx}`}>
                        <span
                          className={`ui-badge ui-mono ${
                            isRoot
                              ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
                              : "border-[#272a30] bg-[#1b1e23] text-zinc-300"
                          }`}
                        >
                          {node}
                          {isRoot && diagnosis.affected_chain.length > 1 ? " (root)" : ""}
                        </span>
                        {idx < diagnosis.affected_chain.length - 1 && (
                          <ArrowRight className="h-3 w-3 text-zinc-600" />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}

            {diagnosis.linked_past_incidents.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-zinc-500">Linked incidents:</span>
                {diagnosis.linked_past_incidents.map((incident, idx) => (
                  <span
                    key={`${incident}-${idx}`}
                    className="ui-badge ui-badge-warning font-normal"
                  >
                    {incident}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Remediation Steps */}
          {diagnosis.remediation_steps.length > 0 && (
            <div className="mt-4">
              <h3 className="ui-section-title mb-2.5">Remediation Runbook</h3>
              <ol className="space-y-2.5">
                {diagnosis.remediation_steps.map((step, idx) => {
                  const stepNum = step.step || idx + 1;
                  return (
                    <li key={`${stepNum}-${idx}`} className="ui-inset p-3.5">
                      <p className="text-xs font-medium text-zinc-100">
                        <span className="ui-mono mr-1.5 text-amber-400">{stepNum}.</span>
                        {step.description}
                      </p>
                      {step.command && (
                        <div className="mt-2.5 flex items-center gap-2">
                          <code className="ui-code min-w-0 flex-1">{step.command}</code>
                          <button
                            type="button"
                            onClick={() => handleCopy(step.command, stepNum)}
                            className="ui-btn ui-btn-secondary ui-btn-sm shrink-0"
                          >
                            {copiedStep === stepNum ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* Do Not Repeat Warnings */}
          {diagnosis.do_not_do_warnings.length > 0 && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <span>Do Not Repeat (Past Failed Fixes)</span>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-rose-100/85">
                {diagnosis.do_not_do_warnings.map((warning, idx) => (
                  <li key={idx}>{warning}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Resolve & Teach Hindsight (Collapsible for neatness) */}
      <section className="ui-panel overflow-hidden">
        <button
          type="button"
          onClick={() => onToggleResolveExpanded(!resolveExpanded)}
          className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-white/[0.02]"
        >
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-4 w-4 text-emerald-400" />
            <span className="ui-section-title">Resolve &amp; Teach Hindsight</span>
            <span className="ui-mono text-[11px] text-zinc-500">retain()</span>
          </div>
          <div className="flex items-center gap-2">
            {resolveSuccess && (
              <span className="ui-badge ui-badge-success">Retained</span>
            )}
            {resolveExpanded ? (
              <ChevronUp className="h-4 w-4 text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-400" />
            )}
          </div>
        </button>

        {resolveExpanded && (
          <div className="border-t border-[#272a30] px-5 py-4 animate-fade-in">
            <p className="mb-3.5 text-xs leading-relaxed text-zinc-400">
              Confirm the true root cause and winning fix to commit this post-mortem into Hindsight memory.
            </p>

            <form onSubmit={onResolve} className="space-y-3">
              <div>
                <label htmlFor="confirmed-root-cause" className="ui-label">
                  Confirmed Root Cause
                </label>
                <input
                  id="confirmed-root-cause"
                  type="text"
                  value={rootCauseInput}
                  onChange={(e) => onRootCauseInputChange(e.target.value)}
                  placeholder="e.g. analytics-worker cron running unpaginated queries every 15 mins..."
                  required
                  className="ui-input"
                />
              </div>

              <div>
                <label htmlFor="winning-fix" className="ui-label">
                  Winning Resolution Fix
                </label>
                <textarea
                  id="winning-fix"
                  rows={3}
                  value={resolutionStepsInput}
                  onChange={(e) => onResolutionStepsInputChange(e.target.value)}
                  placeholder="e.g. Killed analytics-worker PID and capped its DB pool at 20..."
                  required
                  className="ui-input ui-input-mono"
                />
              </div>

              <div>
                <label htmlFor="failed-attempts" className="ui-label">
                  Failed Attempts to Avoid <span className="text-zinc-600">(optional)</span>
                </label>
                <input
                  id="failed-attempts"
                  type="text"
                  value={failedAttemptsInput}
                  onChange={(e) => onFailedAttemptsInputChange(e.target.value)}
                  placeholder="e.g. Restarting postgres-primary only cleared connections for 15 mins..."
                  className="ui-input"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isResolving || !alertTitle.trim() || !service.trim()}
                  className="ui-btn ui-btn-success"
                >
                  {isResolving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving Post-Mortem...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Commit Post-Mortem to Hindsight</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {resolveSuccess && (
              <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                <div className="flex items-center gap-2 font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Post-Mortem Retained · {resolveSuccess.latencyMs}ms · bank:{" "}
                    {resolveSuccess.bankId}
                  </span>
                </div>
                <p className="ui-mono mt-2 text-[11px] leading-relaxed text-emerald-100/75">
                  {resolveSuccess.preview}
                </p>
              </div>
            )}

            {resolveError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{resolveError}</span>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
