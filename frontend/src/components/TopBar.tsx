"use client";

import React from "react";
import {
  Brain,
  Database,
  GitCompare,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { ConsoleTab, HealthResponse } from "@/lib/types";

interface TopBarProps {
  health: HealthResponse | null;
  activeTab: ConsoleTab;
  onTabChange: (tab: ConsoleTab) => void;
  useMemory: boolean;
  onToggleMemory: (next: boolean) => void;
  onSeed: () => void;
  isSeeding: boolean;
  onResetDemo: () => void;
  isResetting: boolean;
}

export function TopBar({
  health,
  activeTab,
  onTabChange,
  useMemory,
  onToggleMemory,
  onSeed,
  isSeeding,
  onResetDemo,
  isResetting,
}: TopBarProps) {
  const hindsightConnected = health?.hindsight.connected ?? false;
  const bankId = health?.bank_id ?? "loading...";

  return (
    <header className="sticky top-0 z-30 border-b border-[#272a30] bg-[#131518]/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-2.5">
        {/* Brand + Status */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-400">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold tracking-tight text-zinc-100">
                Sentinel-Mem
              </h1>
              <span className="ui-badge ui-mono max-w-[180px] truncate border-amber-500/25 bg-amber-500/10 font-normal text-amber-300">
                {bankId}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
              <span
                className={`inline-flex items-center gap-1.5 ${
                  hindsightConnected ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    hindsightConnected ? "bg-emerald-400" : "bg-rose-400"
                  }`}
                />
                Hindsight{" "}
                {hindsightConnected
                  ? health?.hindsight.mode === "cloud"
                    ? "Cloud"
                    : "Local"
                  : "Offline"}
              </span>
              <span className="text-zinc-700">•</span>
              <span className="hidden sm:inline">
                Groq {health?.groq.configured ? "Ready" : "Unconfigured"}
              </span>
            </div>
          </div>
        </div>

        {/* Center Navigation Tabs */}
        <nav
          aria-label="Console views"
          className="flex items-center gap-1 rounded-xl border border-[#272a30] bg-[#0b0c0e] p-1"
        >
          <button
            type="button"
            onClick={() => onTabChange("console")}
            className={`ui-tab ${activeTab === "console" ? "ui-tab-active" : ""}`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Triage Console</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange("compare")}
            className={`ui-tab ${activeTab === "compare" ? "ui-tab-active" : ""}`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span>Before vs. After</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange("explorer")}
            className={`ui-tab ${activeTab === "explorer" ? "ui-tab-active" : ""}`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Memory Bank</span>
          </button>
        </nav>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleMemory(!useMemory)}
            aria-pressed={useMemory}
            className={`ui-btn ui-btn-sm border ${
              useMemory
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                : "border-rose-500/35 bg-rose-500/10 text-rose-200"
            }`}
            title="Toggle Hindsight Memory ON/OFF"
          >
            <Brain
              className={`h-3.5 w-3.5 ${useMemory ? "text-emerald-400" : "text-rose-400"}`}
            />
            <span>Memory</span>
            <span className="ui-mono text-[10px] uppercase font-bold">
              {useMemory ? "ON" : "OFF"}
            </span>
          </button>

          <button
            type="button"
            onClick={onSeed}
            disabled={isSeeding}
            className="ui-btn ui-btn-secondary ui-btn-sm"
            title="Seed 12 historical production post-mortems"
          >
            {isSeeding ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
            ) : (
              <Database className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span>{isSeeding ? "Seeding..." : "Seed 12"}</span>
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            disabled={isResetting}
            className="ui-btn ui-btn-ghost ui-btn-sm"
            title="Switch to a clean isolated demo memory bank"
          >
            {isResetting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            <span>Fresh Bank</span>
          </button>
        </div>
      </div>
    </header>
  );
}
