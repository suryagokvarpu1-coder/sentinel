"""Sentinel-Mem FastAPI backend: Autonomous Incident Response & Post-Mortem Agent."""

import asyncio
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import get_settings
from llm_service import GroqLLMService
from memory_service import HindsightMemoryService
from seed_data import DEMO_SCENARIOS, get_historical_incidents

settings = get_settings()

app = FastAPI(
    title="Sentinel-Mem API",
    description=(
        "Autonomous Incident Response & Post-Mortem Agent powered by "
        "Vectorize Hindsight persistent memory and Groq fast inference."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

memory_service = HindsightMemoryService(settings)
llm_service = GroqLLMService(settings)
session_history: List[Dict[str, Any]] = []


class TriageRequest(BaseModel):
    alert_title: str = Field(..., min_length=1, description="Short alert title or summary")
    service: str = Field(..., min_length=1, description="Affected microservice or component")
    error_log: str = Field(..., min_length=1, description="Raw stack trace or error log")
    use_memory: bool = Field(True, description="Enable Hindsight recall + reflect")
    bank_id: Optional[str] = Field(None, description="Optional override for the Hindsight bank ID")


class CompareRequest(BaseModel):
    alert_title: str = Field(..., min_length=1)
    service: str = Field(..., min_length=1)
    error_log: str = Field(..., min_length=1)
    bank_id: Optional[str] = Field(None)


class MemorySearchRequest(BaseModel):
    query: str = Field(..., min_length=1, description="Search query for Hindsight recall()")
    bank_id: Optional[str] = Field(None, description="Optional override for the Hindsight bank ID")


class SwitchBankRequest(BaseModel):
    bank_id: Optional[str] = Field(None, description="Target bank_id, or empty to restore default")


class ResolveRequest(BaseModel):
    alert_title: str = Field(..., min_length=1)
    service: str = Field(..., min_length=1)
    error_log: str = Field(..., min_length=1)
    root_cause: str = Field(..., min_length=1)
    resolution_steps: str = Field(..., min_length=1)
    failed_attempts: str = Field("", description="Optional failed attempts to avoid next time")
    bank_id: Optional[str] = Field(None, description="Optional override for the Hindsight bank ID")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_bank_id(bank_id: Optional[str]) -> str:
    if bank_id and bank_id.strip():
        return bank_id.strip()
    return memory_service.active_bank_id


def _record_history(entry: Dict[str, Any]) -> None:
    session_history.insert(0, entry)
    if len(session_history) > 40:
        del session_history[40:]


async def _run_hindsight_context(
    service: str, alert_title: str, error_log: str, bank_id: str
) -> tuple[List[Dict[str, Any]], str, List[Dict[str, Any]], Optional[str]]:
    """Run recall() and reflect() against Hindsight and return normalized context + telemetry."""
    recalled_memories: List[Dict[str, Any]] = []
    reflection_summary = ""
    memory_events: List[Dict[str, Any]] = []
    hindsight_error: Optional[str] = None

    recall_query = (
        f"Service: {service}\n"
        f"Alert: {alert_title}\n"
        f"Error Log: {error_log[:1200]}"
    )
    reflect_query = (
        f"Given past production incidents, service dependencies, and failed attempts, "
        f"what recurring root cause or hidden upstream dependency explains this alert on "
        f"'{service}': {alert_title}? Error snippet: {error_log[:600]}"
    )

    try:
        recalled_memories, recall_ms = await memory_service.recall_incidents(
            recall_query, bank_id
        )
        memory_events.append(
            {
                "operation": "RECALL",
                "latency_ms": recall_ms,
                "status": "success",
                "detail": f"Retrieved {len(recalled_memories)} memories via Hindsight recall()",
                "bank_id": bank_id,
                "timestamp": _now_iso(),
            }
        )
    except Exception as exc:
        hindsight_error = f"Hindsight recall failed: {exc}"
        memory_events.append(
            {
                "operation": "RECALL",
                "latency_ms": 0,
                "status": "error",
                "detail": str(exc),
                "bank_id": bank_id,
                "timestamp": _now_iso(),
            }
        )

    if hindsight_error is None:
        try:
            reflection_summary, reflect_ms = await memory_service.reflect_patterns(
                reflect_query,
                bank_id,
                context=f"Active triage for service {service}",
            )
            memory_events.append(
                {
                    "operation": "REFLECT",
                    "latency_ms": reflect_ms,
                    "status": "success",
                    "detail": "Synthesized cross-incident patterns & root-cause hypotheses",
                    "bank_id": bank_id,
                    "timestamp": _now_iso(),
                }
            )
        except Exception as exc:
            hindsight_error = f"Hindsight reflect failed: {exc}"
            memory_events.append(
                {
                    "operation": "REFLECT",
                    "latency_ms": 0,
                    "status": "error",
                    "detail": str(exc),
                    "bank_id": bank_id,
                    "timestamp": _now_iso(),
                }
            )

    return recalled_memories, reflection_summary, memory_events, hindsight_error


@app.get("/api/health")
async def health() -> Dict[str, Any]:
    """Return Hindsight + Groq configuration/connection status without exposing secrets."""
    hindsight_status = await memory_service.check_health()
    return {
        "status": "ok",
        "hindsight": hindsight_status,
        "groq": {
            "configured": llm_service.is_configured(),
            "primary_model": llm_service.primary_model,
            "fallback_model": llm_service.fallback_model,
        },
        "bank_id": memory_service.active_bank_id,
    }


@app.get("/api/scenarios")
async def get_scenarios() -> Dict[str, Any]:
    """Return built-in hackathon demo scenarios."""
    return {"scenarios": DEMO_SCENARIOS}


@app.post("/api/triage")
async def triage_incident(payload: TriageRequest) -> Dict[str, Any]:
    """Triage an alert with optional Hindsight recall + reflect + Groq diagnosis."""
    bank_id = _resolve_bank_id(payload.bank_id)
    recalled_memories: List[Dict[str, Any]] = []
    reflection_summary = ""
    memory_events: List[Dict[str, Any]] = []
    hindsight_error: Optional[str] = None

    if payload.use_memory:
        (
            recalled_memories,
            reflection_summary,
            memory_events,
            hindsight_error,
        ) = await _run_hindsight_context(
            payload.service, payload.alert_title, payload.error_log, bank_id
        )

    try:
        diagnosis = await llm_service.diagnose_incident(
            alert_title=payload.alert_title,
            service=payload.service,
            error_log=payload.error_log,
            use_memory=payload.use_memory,
            recalled_memories=recalled_memories,
            reflection_summary=reflection_summary,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Triage diagnosis failed: {exc}") from exc

    _record_history(
        {
            "id": f"triage-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
            "kind": "triage",
            "service": payload.service,
            "alert_title": payload.alert_title,
            "use_memory": payload.use_memory,
            "bank_id": bank_id,
            "severity": diagnosis.get("severity"),
            "confidence_score": diagnosis.get("confidence_score"),
            "probable_root_cause": diagnosis.get("probable_root_cause"),
            "recalled_count": len(recalled_memories),
            "timestamp": _now_iso(),
        }
    )

    return {
        "diagnosis": diagnosis,
        "use_memory": payload.use_memory,
        "bank_id": bank_id,
        "recalled_memories": recalled_memories,
        "reflection_summary": reflection_summary,
        "memory_events": memory_events,
        "hindsight_error": hindsight_error,
    }


@app.post("/api/compare")
async def compare_incident_triage(payload: CompareRequest) -> Dict[str, Any]:
    """Run Stateless Baseline vs Hindsight Memory-Powered diagnosis side-by-side."""
    bank_id = _resolve_bank_id(payload.bank_id)
    (
        recalled_memories,
        reflection_summary,
        memory_events,
        hindsight_error,
    ) = await _run_hindsight_context(
        payload.service, payload.alert_title, payload.error_log, bank_id
    )

    try:
        baseline_diagnosis, memory_diagnosis = await asyncio.gather(
            llm_service.diagnose_incident(
                alert_title=payload.alert_title,
                service=payload.service,
                error_log=payload.error_log,
                use_memory=False,
                recalled_memories=[],
                reflection_summary="",
            ),
            llm_service.diagnose_incident(
                alert_title=payload.alert_title,
                service=payload.service,
                error_log=payload.error_log,
                use_memory=True,
                recalled_memories=recalled_memories,
                reflection_summary=reflection_summary,
            ),
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Comparison failed: {exc}") from exc

    return {
        "baseline": baseline_diagnosis,
        "memory_enabled": memory_diagnosis,
        "bank_id": bank_id,
        "recalled_memories": recalled_memories,
        "reflection_summary": reflection_summary,
        "memory_events": memory_events,
        "hindsight_error": hindsight_error,
    }


@app.post("/api/memories/search")
async def search_memories(payload: MemorySearchRequest) -> Dict[str, Any]:
    """Query Hindsight persistent memory directly via recall()."""
    bank_id = _resolve_bank_id(payload.bank_id)
    try:
        memories, latency_ms = await memory_service.recall_incidents(payload.query, bank_id)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Hindsight recall search failed: {exc}",
        ) from exc

    return {
        "memories": memories,
        "latency_ms": latency_ms,
        "bank_id": bank_id,
        "event": {
            "operation": "RECALL",
            "latency_ms": latency_ms,
            "status": "success",
            "detail": f"Explorer search '{payload.query[:40]}' -> {len(memories)} memories",
            "bank_id": bank_id,
            "timestamp": _now_iso(),
        },
    }


@app.post("/api/bank/switch")
async def switch_bank(payload: SwitchBankRequest) -> Dict[str, Any]:
    """Switch active Hindsight memory bank or restore default bank."""
    new_bank = memory_service.switch_bank(payload.bank_id)
    return {
        "status": "switched",
        "bank_id": new_bank,
        "default_bank_id": memory_service.default_bank_id,
    }


@app.get("/api/history")
async def get_session_history() -> Dict[str, Any]:
    """Return recent triage and post-mortem resolution events for this session."""
    return {"history": session_history}


@app.post("/api/resolve")
async def resolve_incident(payload: ResolveRequest) -> Dict[str, Any]:
    """Store a verified post-mortem into Hindsight using retain()."""
    bank_id = _resolve_bank_id(payload.bank_id)
    incident_data = {
        "alert_title": payload.alert_title,
        "service": payload.service,
        "symptom": payload.error_log,
        "root_cause": payload.root_cause,
        "winning_fix": payload.resolution_steps,
        "failed_attempts": payload.failed_attempts,
        "timestamp": _now_iso(),
    }
    try:
        preview, latency_ms = await memory_service.retain_postmortem(incident_data, bank_id)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to retain post-mortem in Hindsight: {exc}",
        ) from exc

    _record_history(
        {
            "id": f"resolve-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
            "kind": "resolve",
            "service": payload.service,
            "alert_title": payload.alert_title,
            "use_memory": True,
            "bank_id": bank_id,
            "severity": None,
            "confidence_score": None,
            "probable_root_cause": payload.root_cause,
            "recalled_count": 0,
            "timestamp": _now_iso(),
        }
    )

    return {
        "status": "retained",
        "memory_preview": preview,
        "bank_id": bank_id,
        "latency_ms": latency_ms,
        "event": {
            "operation": "RETAIN",
            "latency_ms": latency_ms,
            "status": "success",
            "detail": f"Retained post-mortem for {payload.service}: {payload.alert_title[:60]}",
            "bank_id": bank_id,
            "timestamp": _now_iso(),
        },
    }


@app.post("/api/seed")
async def seed_historical_incidents() -> Dict[str, Any]:
    """Seed the active Hindsight bank with 12 realistic historical post-mortems."""
    incidents = get_historical_incidents()
    bank_id = memory_service.active_bank_id
    retained_count = 0
    total_latency_ms = 0
    errors: List[str] = []

    async def _retain_one(incident: Dict[str, Any]) -> None:
        nonlocal retained_count, total_latency_ms
        incident_data = {
            "alert_title": incident["alert_title"],
            "service": incident["service_name"],
            "symptom": incident["symptom"],
            "root_cause": incident["root_cause"],
            "winning_fix": incident["winning_fix"],
            "failed_attempts": incident["failed_attempts"],
            "timestamp": incident["timestamp"],
        }
        try:
            _, latency_ms = await memory_service.retain_postmortem(
                incident_data, bank_id, timestamp=incident["timestamp"]
            )
            retained_count += 1
            total_latency_ms += latency_ms
        except Exception as exc:
            errors.append(f"{incident['service_name']}: {exc}")

    # Seed in small batches to avoid overwhelming local/cloud rate limits
    batch_size = 4
    for i in range(0, len(incidents), batch_size):
        await asyncio.gather(
            *(_retain_one(incident) for incident in incidents[i : i + batch_size])
        )

    if retained_count == 0 and errors:
        raise HTTPException(
            status_code=502,
            detail=(
                f"Seeding failed. Ensure Hindsight is reachable at "
                f"{memory_service.base_url}. First error: {errors[0]}"
            ),
        )

    return {
        "status": "seeded",
        "retained_count": retained_count,
        "total_incidents": len(incidents),
        "total_latency_ms": total_latency_ms,
        "bank_id": bank_id,
        "errors": errors,
        "event": {
            "operation": "RETAIN",
            "latency_ms": total_latency_ms,
            "status": "success" if not errors else "partial",
            "detail": f"Seeded {retained_count}/{len(incidents)} historical post-mortems into {bank_id}",
            "bank_id": bank_id,
            "timestamp": _now_iso(),
        },
    }


@app.post("/api/reset-demo")
async def reset_demo() -> Dict[str, Any]:
    """Switch to a clean isolated demo bank_id for fresh Before/After comparisons."""
    new_bank = memory_service.reset_demo_bank()
    session_history.clear()
    return {
        "status": "reset",
        "bank_id": new_bank,
        "message": f"Switched to fresh demo memory bank '{new_bank}'.",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=settings.BACKEND_PORT, reload=True)
