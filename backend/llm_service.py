"""Groq LLM diagnosis service with primary/fallback models and strict JSON validation."""

import json
import re
import time
from typing import Any, Dict, List, Optional

from openai import AsyncOpenAI

from config import Settings, get_settings


def _extract_json_object(raw_text: str) -> Dict[str, Any]:
    """Extract and parse a JSON object from an LLM response safely."""
    if not raw_text or not raw_text.strip():
        raise ValueError("Empty LLM response")

    cleaned = raw_text.strip()
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", cleaned, flags=re.IGNORECASE).strip()

    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, flags=re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        candidate = cleaned[start : end + 1]
        parsed = json.loads(candidate)
        if isinstance(parsed, dict):
            return parsed

    raise ValueError("Could not parse valid JSON object from LLM output")


def _normalize_string_list(raw: Any) -> List[str]:
    if isinstance(raw, list):
        return [str(item).strip() for item in raw if str(item).strip()]
    if isinstance(raw, str) and raw.strip():
        return [raw.strip()]
    return []


def _normalize_diagnosis(
    data: Dict[str, Any], model_used: str, latency_ms: int
) -> Dict[str, Any]:
    """Normalize and validate the diagnosis payload to the exact frontend contract."""
    raw_confidence = data.get("confidence_score", 0.6)
    try:
        confidence = float(raw_confidence)
    except (TypeError, ValueError):
        confidence = 0.6
    if confidence > 1:
        confidence /= 100.0
    confidence = round(max(0.0, min(1.0, confidence)), 2)

    severity = str(data.get("severity") or "MEDIUM").strip().upper()
    if severity not in {"CRITICAL", "HIGH", "MEDIUM"}:
        severity = "MEDIUM"

    raw_steps = data.get("remediation_steps") or []
    steps: List[Dict[str, Any]] = []
    if isinstance(raw_steps, list):
        for idx, item in enumerate(raw_steps, start=1):
            if isinstance(item, dict):
                try:
                    step_number = int(item.get("step", idx))
                except (TypeError, ValueError):
                    step_number = idx
                description = (
                    item.get("description")
                    or item.get("explanation")
                    or item.get("title")
                    or f"Remediation step {idx}"
                )
                steps.append(
                    {
                        "step": step_number,
                        "description": str(description),
                        "command": str(item.get("command") or ""),
                    }
                )
            elif isinstance(item, str) and item.strip():
                steps.append({"step": idx, "description": item.strip(), "command": ""})

    raw_mttr = data.get("estimated_mttr_minutes")
    try:
        mttr = int(raw_mttr) if raw_mttr is not None else 15
    except (TypeError, ValueError):
        mttr = 15
    mttr = max(1, min(480, mttr))

    return {
        "probable_root_cause": str(
            data.get("probable_root_cause") or "Unable to determine root cause."
        ),
        "confidence_score": confidence,
        "severity": severity,
        "diagnosis_summary": str(
            data.get("diagnosis_summary") or data.get("summary") or ""
        ),
        "affected_chain": _normalize_string_list(data.get("affected_chain")),
        "estimated_mttr_minutes": mttr,
        "memory_impact_note": str(data.get("memory_impact_note") or ""),
        "remediation_steps": steps,
        "do_not_do_warnings": _normalize_string_list(data.get("do_not_do_warnings")),
        "linked_past_incidents": _normalize_string_list(data.get("linked_past_incidents")),
        "model_used": model_used,
        "latency_ms": latency_ms,
    }


class GroqLLMService:
    """Async Groq client using the OpenAI-compatible API with primary + fallback models."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self.api_key = self.settings.GROQ_API_KEY.strip()
        self.base_url = self.settings.GROQ_BASE_URL.strip()
        self.primary_model = self.settings.PRIMARY_MODEL.strip()
        self.fallback_model = self.settings.FALLBACK_MODEL.strip()
        self.timeout_seconds = 45.0
        self.temperature = 0.2
        self.max_tokens = 1400

    def is_configured(self) -> bool:
        return self.settings.groq_configured

    def _get_client(self) -> AsyncOpenAI:
        if not self.is_configured():
            raise RuntimeError(
                "GROQ_API_KEY is not configured. Set GROQ_API_KEY in backend/.env."
            )
        return AsyncOpenAI(
            api_key=self.api_key,
            base_url=self.base_url,
            timeout=self.timeout_seconds,
        )

    async def diagnose_incident(
        self,
        alert_title: str,
        service: str,
        error_log: str,
        use_memory: bool,
        recalled_memories: List[Dict[str, Any]],
        reflection_summary: str,
    ) -> Dict[str, Any]:
        """Generate structured incident diagnosis using primary + fallback Groq models."""
        system_prompt = (
            "You are Sentinel-Mem, an expert SRE and Autonomous Incident Commander.\n"
            "Analyze the production alert and return ONLY one valid JSON object matching this exact schema:\n"
            "{\n"
            '  "probable_root_cause": "concise technical root cause",\n'
            '  "confidence_score": 0.0 to 1.0 number,\n'
            '  "severity": "CRITICAL | HIGH | MEDIUM",\n'
            '  "diagnosis_summary": "2-3 sentence executive triage summary",\n'
            '  "affected_chain": ["symptom-service", "upstream-db-or-dependency", "root-cause-service"],\n'
            '  "estimated_mttr_minutes": integer minutes to resolve,\n'
            '  "memory_impact_note": "1 sentence on how Hindsight memory informed this (or empty if stateless)",\n'
            '  "remediation_steps": [\n'
            '    {"step": 1, "description": "why this step helps", "command": "exact shell/SQL/kubectl command or empty string"}\n'
            "  ],\n"
            '  "do_not_do_warnings": ["things to avoid based on past failed attempts or blast radius"],\n'
            '  "linked_past_incidents": ["short references to relevant historical incidents"]\n'
            "}\n"
            "Rules:\n"
            "- Output strictly valid JSON with no markdown fences or extra commentary.\n"
            "- confidence_score must be a decimal between 0 and 1.\n"
            "- When Hindsight memories and reflections are provided, prioritize specific root causes, "
            "hidden service dependencies, exact winning commands, and past failed attempts from memory.\n"
            "- In stateless baseline mode (no memories), diagnose only from the alert text and do not invent "
            "organization-specific cron jobs or hidden dependencies."
        )

        if use_memory and (recalled_memories or reflection_summary):
            memory_lines = []
            for i, mem in enumerate(recalled_memories[:8], start=1):
                score = mem.get("score")
                score_str = f"{score:.2f}" if isinstance(score, (int, float)) else "N/A"
                memory_lines.append(
                    f"{i}. [{mem.get('fact_type', 'memory')} | score={score_str}] {mem.get('text', '')}"
                )
            memory_block = (
                "\n".join(memory_lines) if memory_lines else "No specific memories recalled."
            )
            user_prompt = (
                f"MODE: Hindsight Memory ENABLED\n"
                f"SERVICE: {service}\n"
                f"ALERT TITLE: {alert_title}\n"
                f"ERROR LOG:\n{error_log}\n\n"
                f"--- HINDSIGHT REFLECTION SYNTHESIS ---\n"
                f"{reflection_summary or 'No reflection synthesis available.'}\n\n"
                f"--- HINDSIGHT RECALLED MEMORIES ---\n"
                f"{memory_block}\n"
            )
        else:
            mode_note = (
                "Stateless Baseline Mode (Hindsight Memory DISABLED)"
                if not use_memory
                else "Hindsight Memory ENABLED (no prior matching incidents found yet)"
            )
            user_prompt = (
                f"MODE: {mode_note}\n"
                f"SERVICE: {service}\n"
                f"ALERT TITLE: {alert_title}\n"
                f"ERROR LOG:\n{error_log}\n"
            )

        client = self._get_client()
        last_error: Optional[Exception] = None

        for model_name in (self.primary_model, self.fallback_model):
            for attempt in range(2):
                started = time.perf_counter()
                try:
                    kwargs: Dict[str, Any] = {
                        "model": model_name,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": self.temperature,
                        "max_tokens": self.max_tokens,
                    }
                    if attempt == 0:
                        kwargs["response_format"] = {"type": "json_object"}

                    response = await client.chat.completions.create(**kwargs)
                    raw_content = response.choices[0].message.content or ""
                    parsed = _extract_json_object(raw_content)
                    elapsed_ms = int((time.perf_counter() - started) * 1000)
                    return _normalize_diagnosis(parsed, model_name, elapsed_ms)
                except Exception as exc:
                    last_error = exc
                    continue

        raise RuntimeError(f"All Groq models failed: {last_error}")
