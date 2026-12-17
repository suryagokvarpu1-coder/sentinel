"use client";

import React, { useState } from "react";
import {
  Activity,
  BrainCircuit,
  Clock,
  History,
  Layers,
  Sparkles,
  Tag,
} from "lucide-react";
import { MemoryEvent, RecalledMemory, SessionHistoryItem } from "@/lib/types";

interface MemoryInspectorPanelProps {
  useMemory: boolean;
  recalledMemories: RecalledMemory[];
  reflectionSummary: string;
  memoryEvents: MemoryEvent[];
  sessionHistory: SessionHistoryItem[];
  isAnalyzing: boolean;
}

type InspectorTab = "brain" | "telemetry" | "history";

export function MemoryInspectorPanel({
  useMemory,
  recalledMemories,
  reflectionSummary,
  memoryEvents,
  sessionHistory,
  isAnalyzing,
}: MemoryInspectorPanelProps) {
  const [tab, setTab] = useState<InspectorTab>("brain");

  return (
    <div className="flex flex-col gap-4">
      {/* Inspector Tab Switcher */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#272a30] bg-[#131518] p-1.5">
        <button
          type="button"
          onClick={() => setTab("brain")}
          className={`ui-tab flex-1 justify-center ${
            tab === "brain" ? "ui-tab-active" : ""
          }`}
        >
          <BrainCircuit className="h-3.5 w-3.5" />
          <span>Brain ({recalledMemories.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("telemetry")}
          className={`ui-tab flex-1 justify-center ${
            tab === "telemetry" ? "ui-tab-active" : ""
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Telemetry ({memoryEvents.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`ui-tab flex-1 justify-center ${
            tab === "history" ? "ui-tab-active" : ""
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>History ({sessionHistory.length})</span>
        </button>
      </div>

      {/* Tab 1: Synthesis & Recall */}
      {tab === "brain" && (
        <>
          <section className="ui-panel ui-panel-pad border-amber-500/30 bg-amber-500/[0.06]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-amber-400" />
                <h2 className="ui-section-title">Cross-Incident Reflection</h2>
              </div>
              <span className="ui-mono text-[11px] text-amber-300/80">reflect()</span>
            </div>

            {!useMemory ? (
              <div className="rounded-xl border border-dashed border-rose-500/25 bg-[#0b0c0e]/60 p-4 text-xs leading-relaxed text-zinc-400">
                <strong className="font-semibold text-zinc-300">Memory disabled.</strong>{" "}
                Hindsight <code className="ui-mono">recall()</code> and{" "}
                <code className="ui-mono">reflect()</code> are bypassed in stateless baseline mode.
              </div>
            ) : isAnalyzing ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/25 bg-[#0b0c0e]/50 p-4 text-xs text-amber-100">
                <Sparkles className="h-4 w-4 animate-pulse text-amber-400" />
                <span>Synthesizing recurring patterns and hidden service dependencies...</span>
              </div>
            ) : reflectionSummary ? (
              <div className="rounded-xl border border-amber-500/20 bg-[#0b0c0e]/60 p-4 animate-fade-in">
                <p className="whitespace-pre-line text-xs leading-relaxed text-amber-50/90">
                  {reflectionSummary}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-amber-500/20 bg-[#0b0c0e]/40 p-4 text-xs leading-relaxed text-zinc-400">
                Run an incident triage with Memory ON to see synthesized root causes and dependencies.
              </div>
            )}
          </section>

          <section className="ui-panel ui-panel-pad">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-amber-400" />
                <h2 className="ui-section-title">Recalled Memories</h2>
              </div>
              <span className="ui-badge ui-mono font-normal">
                {recalledMemories.length} matches
              </span>
            </div>

            {recalledMemories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#272a30] bg-[#0b0c0e] p-5 text-center text-xs leading-relaxed text-zinc-500">
                {useMemory
                  ? "No memories retrieved yet. Seed 12 historical incidents or resolve an incident first."
                  : "Memory retrieval skipped because Memory Mode is OFF."}
              </div>
            ) : (
              <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {recalledMemories.map((memory, idx) => {
                  const matchPct =
                    memory.score === null
                      ? null
                      : Math.round(memory.score <= 1 ? memory.score * 100 : memory.score);

                  return (
                    <article key={memory.id || idx} className="ui-inset p-3.5 animate-fade-in">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {matchPct !== null && (
                            <span className="ui-badge ui-badge-success ui-mono font-semibold">
                              {matchPct}% MATCH
                            </span>
                          )}
                          <span className="ui-badge ui-mono font-normal uppercase">
                            {memory.fact_type || "experience"}
                          </span>
                        </div>
                        {memory.timestamp && (
                          <span className="flex items-center gap-1 text-[10px] text-zinc-500">
                            <Clock className="h-3 w-3" />
                            {new Date(memory.timestamp).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                        {memory.text}
                      </p>

                      {memory.entities && memory.entities.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <Tag className="h-3 w-3 text-zinc-600" />
                          {memory.entities.slice(0, 6).map((entity) => (
                            <span
                              key={entity}
                              className="ui-badge ui-mono h-5 border-amber-500/20 bg-amber-500/10 px-1.5 font-normal text-amber-300"
                            >
                              {entity}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* Tab 2: Live Operations Telemetry */}
      {tab === "telemetry" && (
        <section className="ui-panel ui-panel-pad animate-fade-in">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-amber-400" />
              <h2 className="ui-section-title">Live Memory Operations</h2>
            </div>
            <span className="text-[11px] text-zinc-500">Audit trail</span>
          </div>

          {memoryEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#272a30] bg-[#0b0c0e] p-5 text-center text-xs text-zinc-500">
              RECALL, REFLECT, and RETAIN events will appear here with latency.
            </div>
          ) : (
            <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {memoryEvents.map((event, idx) => {
                const badgeTone =
                  event.operation === "RECALL"
                    ? "ui-badge-success"
                    : event.operation === "REFLECT"
                    ? "ui-badge-warning"
                    : "";

                return (
                  <div
                    key={`${event.timestamp}-${idx}`}
                    className="ui-inset ui-mono flex items-start justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`ui-badge ui-mono h-5 px-1.5 ${badgeTone}`}>
                          {event.operation} ({event.latency_ms}ms)
                        </span>
                        <span className="truncate font-sans text-xs text-zinc-300">
                          {event.detail}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-zinc-600">
                        bank={event.bank_id} · {new Date(event.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-semibold ${
                        event.status === "error" ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {event.status === "error" ? "ERR" : "OK"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Session History */}
      {tab === "history" && (
        <section className="ui-panel ui-panel-pad animate-fade-in">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-amber-400" />
              <h2 className="ui-section-title">Session Timeline</h2>
            </div>
            <span className="text-[11px] text-zinc-500">Recent runs</span>
          </div>

          {sessionHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#272a30] bg-[#0b0c0e] p-5 text-center text-xs text-zinc-500">
              Your triage and post-mortem resolution timeline will appear here.
            </div>
          ) : (
            <div className="max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
              {sessionHistory.map((item) => (
                <div key={item.id} className="ui-inset p-3.5">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`ui-badge uppercase ${
                          item.kind === "resolve"
                            ? "ui-badge-success"
                            : item.use_memory
                            ? "ui-badge-warning"
                            : "ui-badge-danger"
                        }`}
                      >
                        {item.kind === "resolve"
                          ? "RETAINED"
                          : item.use_memory
                          ? "MEMORY ON"
                          : "STATELESS"}
                      </span>
                      <span className="ui-mono text-xs font-semibold text-zinc-200">
                        {item.service}
                      </span>
                    </div>
                    <span className="ui-mono text-[10px] text-zinc-500">
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-zinc-300">{item.alert_title}</p>
                  {item.probable_root_cause && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500">
                      {item.probable_root_cause}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
