"use client";

import React, { useEffect, useState } from "react";
import {
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Layers,
  Loader2,
  SkipForward,
} from "lucide-react";
import { MemoryEvent, TriageResponse } from "@/lib/types";

interface PipelineStepperProps {
  useMemory: boolean;
  isAnalyzing: boolean;
  triageResult: TriageResponse | null;
}

export function PipelineStepper({
  useMemory,
  isAnalyzing,
  triageResult,
}: PipelineStepperProps) {
  const [activeStage, setActiveStage] = useState<number>(0);

  useEffect(() => {
    if (!isAnalyzing) {
      setActiveStage(0);
      return;
    }
    setActiveStage(useMemory ? 1 : 3);
    if (!useMemory) return;

    const t1 = setTimeout(() => setActiveStage(2), 900);
    const t2 = setTimeout(() => setActiveStage(3), 1900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isAnalyzing, useMemory]);

  const recallEvent: MemoryEvent | undefined = triageResult?.memory_events?.find(
    (e) => e.operation === "RECALL"
  );
  const reflectEvent: MemoryEvent | undefined = triageResult?.memory_events?.find(
    (e) => e.operation === "REFLECT"
  );

  const stages = [
    {
      id: 1,
      title: "1. TEMPR recall()",
      subtitle: useMemory
        ? recallEvent
          ? `${triageResult?.recalled_memories.length ?? 0} memories · ${recallEvent.latency_ms}ms`
          : "Semantic + BM25 + Graph"
        : "Bypassed (Stateless)",
      icon: Layers,
      skipped: !useMemory,
      done: Boolean(!isAnalyzing && triageResult && useMemory && recallEvent),
      running: isAnalyzing && useMemory && activeStage === 1,
    },
    {
      id: 2,
      title: "2. Pattern reflect()",
      subtitle: useMemory
        ? reflectEvent
          ? `Synthesized · ${reflectEvent.latency_ms}ms`
          : "Root-cause synthesis"
        : "Bypassed (Stateless)",
      icon: BrainCircuit,
      skipped: !useMemory,
      done: Boolean(!isAnalyzing && triageResult && useMemory && reflectEvent),
      running: isAnalyzing && useMemory && activeStage === 2,
    },
    {
      id: 3,
      title: "3. Groq Inference",
      subtitle:
        !isAnalyzing && triageResult
          ? `${triageResult.diagnosis.model_used} · ${triageResult.diagnosis.latency_ms}ms`
          : "Structured diagnosis & runbook",
      icon: Cpu,
      skipped: false,
      done: Boolean(!isAnalyzing && triageResult),
      running: isAnalyzing && activeStage === 3,
    },
  ];

  return (
    <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      {stages.map((stage) => {
        const Icon = stage.icon;
        const borderClass = stage.running
          ? "border-amber-500/50 bg-amber-500/[0.08]"
          : stage.done
          ? "border-emerald-500/35 bg-emerald-500/[0.05]"
          : stage.skipped
          ? "border-[#1e2126] bg-[#131518]/60 opacity-55"
          : "border-[#272a30] bg-[#131518]";

        return (
          <div
            key={stage.id}
            className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-all duration-200 ${borderClass}`}
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                stage.running
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                  : stage.done
                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-400"
                  : "border-[#272a30] bg-[#1b1e23] text-zinc-500"
              }`}
            >
              {stage.running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : stage.done ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : stage.skipped ? (
                <SkipForward className="h-3.5 w-3.5" />
              ) : (
                <Icon className="h-3.5 w-3.5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-zinc-200">
                {stage.title}
              </div>
              <div className="ui-mono truncate text-[10px] text-zinc-500">
                {stage.subtitle}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
