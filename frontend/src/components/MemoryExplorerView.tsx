"use client";

import React, { useState } from "react";
import { Clock, Database, Loader2, Search, Tag, XCircle } from "lucide-react";
import { MemoryEvent, RecalledMemory } from "@/lib/types";

interface MemoryExplorerViewProps {
  apiBase: string;
  bankId: string;
  onMemoryEvent: (ev: MemoryEvent) => void;
}

const QUICK_QUERIES = [
  "analytics-worker",
  "postgres-primary",
  "504 Gateway Timeout",
  "redis cache stampede",
  "OOMKill",
  "kafka consumer lag",
];

export function MemoryExplorerView({
  apiBase,
  bankId,
  onMemoryEvent,
}: MemoryExplorerViewProps) {
  const [query, setQuery] = useState<string>("postgres connection pool");
  const [results, setResults] = useState<RecalledMemory[]>([]);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const runSearch = async (searchText: string) => {
    const trimmed = searchText.trim();
    if (!trimmed) return;
    setIsSearching(true);
    setError(null);

    try {
      const res = await fetch(`${apiBase}/api/memories/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `HTTP ${res.status}`);
      }
      setResults(data.memories || []);
      setLatencyMs(data.latency_ms ?? null);
      setHasSearched(true);
      if (data.event) {
        onMemoryEvent(data.event as MemoryEvent);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Memory search failed.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <section className="ui-panel ui-panel-pad">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-amber-400" />
            <h2 className="ui-section-title">Hindsight Memory Bank Explorer</h2>
          </div>
          <span className="ui-badge ui-mono border-amber-500/25 bg-amber-500/10 text-amber-300">
            bank: {bankId}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search post-mortems, services, error codes, or root causes..."
              className="ui-input ui-input-icon"
            />
          </div>
          <button type="submit" disabled={isSearching} className="ui-btn ui-btn-primary">
            {isSearching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <>
                <Search className="h-3.5 w-3.5" />
                <span>Recall Memories</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] text-zinc-500">Quick queries:</span>
          {QUICK_QUERIES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuery(q);
                runSearch(q);
              }}
              className="rounded-lg border border-[#272a30] bg-[#1b1e23] px-2.5 py-1 text-[11px] text-zinc-400 transition hover:border-amber-500/40 hover:text-amber-200"
            >
              {q}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {hasSearched && (
        <section className="ui-panel ui-panel-pad">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="ui-section-title">
              Retrieved Memories ({results.length})
            </h3>
            {latencyMs !== null && (
              <span className="ui-mono text-[11px] text-zinc-500">
                TEMPR recall() · {latencyMs}ms
              </span>
            )}
          </div>

          {results.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#272a30] bg-[#0b0c0e] p-6 text-center text-xs text-zinc-500">
              No matching memories found in <span className="ui-mono">{bankId}</span>. Try seeding
              12 historical incidents or committing a post-mortem first.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {results.map((memory, idx) => {
                const matchPct =
                  memory.score === null
                    ? null
                    : Math.round(memory.score <= 1 ? memory.score * 100 : memory.score);
                return (
                  <article key={memory.id || idx} className="ui-inset p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {matchPct !== null && (
                          <span className="ui-badge ui-badge-success ui-mono">
                            {matchPct}% MATCH
                          </span>
                        )}
                        <span className="ui-badge ui-mono uppercase">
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
      )}
    </div>
  );
}
