"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  Clock,
  GitBranch,
  GitCompare,
  Loader2,
  Play,
  Sparkles,
  XCircle,
} from "lucide-react";
import { CompareResponse, DemoScenario, Diagnosis } from "@/lib/types";

interface CompareViewProps {
  scenarios: DemoScenario[];
  selectedScenarioId: string;
  onSelectScenario: (id: string) => void;
  service: string;
  alertTitle: string;
  errorLog: string;
  onRunCompare: () => void;
  isComparing: boolean;
  compareResult: CompareResponse | null;
  compareError: string | null;
}

function DiagnosisColumn({
  title,
  badgeText,
  tone,
  diagnosis,
}: {
  title: string;
  badgeText: string;
  tone: "baseline" | "memory";
  diagnosis: Diagnosis;
}) {
  const confidencePct = Math.round(
    diagnosis.confidence_score <= 1
      ? diagnosis.confidence_score * 100
      : diagnosis.confidence_score
  );
  const isMemory = tone === "memory";

  return (
    <section
      className={`ui-panel ui-panel-pad animate-fade-in ${
        isMemory ? "border-emerald-500/35 bg-emerald-500/[0.03]" : "border-rose-500/25"
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#272a30] pb-3">
        <div className="flex items-center gap-2">
          <Brain className={`h-4 w-4 ${isMemory ? "text-emerald-400" : "text-rose-400"}`} />
          <h3 className="ui-section-title">{title}</h3>
        </div>
        <span className={`ui-badge ${isMemory ? "ui-badge-success" : "ui-badge-danger"}`}>
          {badgeText}
        </span>
      </div>

      {/* Metrics Row */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        <div className="ui-inset p-2.5 text-center">
          <div className="text-[10px] uppercase text-zinc-500">Confidence</div>
          <div
            className={`ui-mono mt-0.5 text-sm font-bold ${
              isMemory ? "text-emerald-400" : "text-zinc-300"
            }`}
          >
            {confidencePct}%
          </div>
        </div>
        <div className="ui-inset p-2.5 text-center">
          <div className="text-[10px] uppercase text-zinc-500">Est. MTTR</div>
          <div className="ui-mono mt-0.5 flex items-center justify-center gap-1 text-sm font-bold text-zinc-200">
            <Clock className="h-3 w-3 text-zinc-400" />
            {diagnosis.estimated_mttr_minutes}m
          </div>
        </div>
        <div className="ui-inset p-2.5 text-center">
          <div className="text-[10px] uppercase text-zinc-500">LLM Latency</div>
          <div className="ui-mono mt-0.5 text-sm font-bold text-zinc-300">
            {diagnosis.latency_ms}ms
          </div>
        </div>
      </div>

      {/* Root Cause */}
      <div className="ui-inset p-3.5">
        <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
          <Sparkles className="h-3 w-3" />
          <span>Probable Root Cause</span>
        </div>
        <p className="text-xs font-medium leading-relaxed text-zinc-100">
          {diagnosis.probable_root_cause}
        </p>
        {diagnosis.diagnosis_summary && (
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
            {diagnosis.diagnosis_summary}
          </p>
        )}
      </div>

      {/* Affected Chain */}
      {diagnosis.affected_chain && diagnosis.affected_chain.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            <GitBranch className="h-3 w-3 text-amber-400" />
            <span>Dependency Chain</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {diagnosis.affected_chain.map((node, idx) => (
              <React.Fragment key={`${node}-${idx}`}>
                <span className="ui-badge ui-mono">{node}</span>
                {idx < diagnosis.affected_chain.length - 1 && (
                  <ArrowRight className="h-3 w-3 text-zinc-600" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Top Remediation Steps */}
      {diagnosis.remediation_steps.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Recommended Actions
          </div>
          <ol className="space-y-2">
            {diagnosis.remediation_steps.slice(0, 3).map((step, idx) => (
              <li key={idx} className="ui-inset p-3 text-xs text-zinc-300">
                <span className="ui-mono mr-1.5 text-amber-400">{step.step || idx + 1}.</span>
                {step.description}
                {step.command && (
                  <code className="ui-code mt-2 block">{step.command}</code>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Do Not Repeat */}
      {diagnosis.do_not_do_warnings.length > 0 && (
        <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Avoided Mistakes</span>
          </div>
          <ul className="list-disc space-y-1 pl-4 text-[11px] text-rose-100/85">
            {diagnosis.do_not_do_warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function CompareView({
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  service,
  alertTitle,
  errorLog,
  onRunCompare,
  isComparing,
  compareResult,
  compareError,
}: CompareViewProps) {
  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header Control Bar */}
      <section className="ui-panel ui-panel-pad">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-amber-400" />
              <h2 className="ui-section-title">Before vs. After Side-by-Side Comparison</h2>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Runs <span className="text-zinc-200 font-medium">{service}</span> ({alertTitle}) in
              parallel: <span className="text-rose-300">Stateless Baseline</span> vs.{" "}
              <span className="text-emerald-300">Hindsight Memory-Powered</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {scenarios.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScenario(sc.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  selectedScenarioId === sc.id
                    ? "border-amber-500/45 bg-amber-500/15 text-amber-200"
                    : "border-[#272a30] bg-[#1b1e23] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {sc.label}
              </button>
            ))}

            <button
              type="button"
              onClick={onRunCompare}
              disabled={isComparing || !service.trim() || !alertTitle.trim() || !errorLog.trim()}
              className="ui-btn ui-btn-primary"
            >
              {isComparing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Comparing...</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Run Side-by-Side Comparison</span>
                </>
              )}
            </button>
          </div>
        </div>

        {compareError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{compareError}</span>
          </div>
        )}
      </section>

      {compareResult ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DiagnosisColumn
            title="Before: Stateless Baseline"
            badgeText="Memory OFF"
            tone="baseline"
            diagnosis={compareResult.baseline}
          />
          <DiagnosisColumn
            title="After: Sentinel-Mem + Hindsight"
            badgeText={`${compareResult.recalled_memories.length} Memories Recalled`}
            tone="memory"
            diagnosis={compareResult.memory_enabled}
          />
        </div>
      ) : (
        <div className="ui-panel ui-panel-pad text-center">
          <p className="text-xs text-zinc-400">
            Select a scenario (e.g., <strong className="text-zinc-200">Step 2: Cascading Checkout 504 Timeout</strong>)
            and click <strong className="text-amber-300">Run Side-by-Side Comparison</strong> to see the
            exact difference Hindsight persistent memory makes.
          </p>
        </div>
      )}
    </div>
  );
}
