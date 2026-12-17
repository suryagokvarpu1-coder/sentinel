"""Vectorize Hindsight persistent-memory service for Sentinel-Mem."""

import asyncio
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from hindsight_client import Hindsight

from config import Settings, get_settings


def _extract_score(scores_obj: Any) -> Optional[float]:
    """Extract a representative relevance score from Hindsight RecallResult.scores."""
    if scores_obj is None:
        return None
    if isinstance(scores_obj, (int, float)):
        return round(float(scores_obj), 4)
    if isinstance(scores_obj, dict):
        for key in ("combined", "rrf", "score", "rerank", "semantic", "bm25"):
            val = scores_obj.get(key)
            if isinstance(val, (int, float)):
                return round(float(val), 4)
        numeric_vals = [float(v) for v in scores_obj.values() if isinstance(v, (int, float))]
        if numeric_vals:
            return round(max(numeric_vals), 4)
    return None


def _extract_entities(entities_obj: Any) -> List[str]:
    """Normalize Hindsight entities into a list of readable strings."""
    if not entities_obj:
        return []
    result: List[str] = []
    if isinstance(entities_obj, dict):
        for key, value in entities_obj.items():
            if isinstance(key, str) and key.strip():
                result.append(key.strip())
            if isinstance(value, str) and value.strip():
                result.append(value.strip())
        return list(dict.fromkeys(result))
    if isinstance(entities_obj, list):
        for item in entities_obj:
            if isinstance(item, str):
                if item.strip():
                    result.append(item.strip())
            elif isinstance(item, dict):
                name = item.get("name") or item.get("entity") or item.get("text")
                if name:
                    result.append(str(name))
            else:
                name = getattr(item, "name", None) or getattr(item, "text", None)
                if name:
                    result.append(str(name))
    return list(dict.fromkeys(result))


def format_postmortem_document(incident_data: Dict[str, Any]) -> str:
    """Format a structured incident post-mortem for Hindsight retain()."""
    ts = incident_data.get("timestamp") or datetime.now(timezone.utc).isoformat()
    return (
        f"[PRODUCTION INCIDENT POST-MORTEM]\n"
        f"Timestamp: {ts}\n"
        f"Service: {str(incident_data.get('service', 'unknown')).strip()}\n"
        f"Alert Title: {str(incident_data.get('alert_title', '')).strip()}\n"
        f"Symptom / Error Log: {str(incident_data.get('symptom', '')).strip()}\n"
        f"Confirmed Root Cause: {str(incident_data.get('root_cause', '')).strip()}\n"
        f"Winning Resolution Fix: {str(incident_data.get('winning_fix', '')).strip()}\n"
        f"Failed Attempts / Do-Not-Do: "
        f"{str(incident_data.get('failed_attempts') or 'None recorded').strip()}\n"
    )


class HindsightMemoryService:
    """Async wrapper around hindsight-client with safe error handling and latency timing."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self.base_url = self.settings.HINDSIGHT_BASE_URL.strip().rstrip("/")
        raw_key = self.settings.HINDSIGHT_API_KEY.strip()
        self.api_key: Optional[str] = raw_key if raw_key else None
        self.default_bank_id = self.settings.bank_id
        self.active_bank_id = self.default_bank_id

    def _build_client(self) -> Hindsight:
        return Hindsight(
            base_url=self.base_url,
            api_key=self.api_key,
            timeout=60.0,
        )

    @staticmethod
    async def _close_client(client: Hindsight) -> None:
        if hasattr(client, "close"):
            await asyncio.to_thread(client.close)

    def mode_label(self) -> str:
        return "cloud" if "vectorize.io" in self.base_url or "hindsight.ai" in self.base_url else "local"

    async def check_health(self) -> Dict[str, Any]:
        """Check whether the configured Hindsight server is reachable (never exposes keys)."""
        headers: Dict[str, str] = {}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        timeout = 4.0
        for path in ("/health", "/v1/health", "/"):
            try:
                async with httpx.AsyncClient(timeout=timeout) as http:
                    resp = await http.get(f"{self.base_url}{path}", headers=headers)
                    if resp.status_code < 400:
                        return {
                            "connected": True,
                            "configured": self.settings.hindsight_configured,
                            "base_url": self.base_url,
                            "mode": self.mode_label(),
                            "bank_id": self.active_bank_id,
                            "status_code": resp.status_code,
                        }
            except Exception:
                continue

        return {
            "connected": False,
            "configured": self.settings.hindsight_configured,
            "base_url": self.base_url,
            "mode": self.mode_label(),
            "bank_id": self.active_bank_id,
            "error": f"Cannot reach Hindsight at {self.base_url}",
        }

    async def recall_incidents(
        self, query: str, bank_id: str
    ) -> Tuple[List[Dict[str, Any]], int]:
        """Run recall() against Hindsight and normalize memories for the UI."""
        started = time.perf_counter()
        client = self._build_client()
        try:
            response = await asyncio.to_thread(
                client.recall,
                bank_id=bank_id,
                query=query,
                budget="mid",
                max_tokens=4096,
                include_entities=True,
            )
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            items: List[Dict[str, Any]] = []
            for result in getattr(response, "results", []) or []:
                ts_val = getattr(result, "occurred_start", None) or getattr(
                    result, "mentioned_at", None
                )
                fact_type = (
                    getattr(result, "type", None)
                    or getattr(result, "fact_type", None)
                    or "experience"
                )
                items.append(
                    {
                        "id": str(getattr(result, "id", "")),
                        "text": str(getattr(result, "text", "")),
                        "fact_type": str(fact_type),
                        "entities": _extract_entities(getattr(result, "entities", None)),
                        "score": _extract_score(getattr(result, "scores", None)),
                        "timestamp": (
                            ts_val.isoformat()
                            if hasattr(ts_val, "isoformat")
                            else (str(ts_val) if ts_val else None)
                        ),
                    }
                )
            return items, elapsed_ms
        finally:
            await self._close_client(client)

    async def reflect_patterns(
        self, query: str, bank_id: str, context: Optional[str] = None
    ) -> Tuple[str, int]:
        """Run reflect() to synthesize cross-incident patterns and dependencies."""
        started = time.perf_counter()
        client = self._build_client()
        try:
            response = await asyncio.to_thread(
                client.reflect,
                bank_id=bank_id,
                query=query,
                budget="low",
                context=context,
            )
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            text = str(getattr(response, "text", "") or "").strip()
            return text, elapsed_ms
        finally:
            await self._close_client(client)

    async def retain_postmortem(
        self,
        incident_data: Dict[str, Any],
        bank_id: str,
        timestamp: Optional[str] = None,
    ) -> Tuple[str, int]:
        """Format and retain a structured post-mortem into Hindsight."""
        started = time.perf_counter()
        doc = format_postmortem_document({**incident_data, "timestamp": timestamp or incident_data.get("timestamp")})
        client = self._build_client()
        try:
            await asyncio.to_thread(
                client.retain,
                bank_id=bank_id,
                content=doc,
                timestamp=timestamp or incident_data.get("timestamp"),
                context="incident_postmortem",
                metadata={
                    "service_name": str(incident_data.get("service", "")),
                    "alert_title": str(incident_data.get("alert_title", ""))[:200],
                },
            )
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            preview = doc[:280] + ("..." if len(doc) > 280 else "")
            return preview, elapsed_ms
        finally:
            await self._close_client(client)

    def reset_demo_bank(self) -> str:
        """Switch to an isolated fresh demo bank_id for clean Before/After demos."""
        timestamp = int(time.time())
        self.active_bank_id = f"demo-session-{timestamp}"
        return self.active_bank_id

    def switch_bank(self, bank_id: Optional[str] = None) -> str:
        """Switch active_bank_id to the given bank or back to the default bank."""
        cleaned = (bank_id or "").strip()
        self.active_bank_id = cleaned if cleaned else self.default_bank_id
        return self.active_bank_id
