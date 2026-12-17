"""Historical production incidents and demo scenarios for Sentinel-Mem."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List


def _days_ago(days: int, hour: int = 14, minute: int = 30) -> str:
    dt = datetime.now(timezone.utc) - timedelta(days=days)
    dt = dt.replace(hour=hour, minute=minute, second=0, microsecond=0)
    return dt.isoformat()


def get_historical_incidents() -> List[Dict[str, Any]]:
    """Return 12 realistic historical production incidents from the past 60 days."""
    return [
        {
            "alert_title": "PostgreSQL connection pool saturation on billing-worker",
            "service_name": "postgres-billing",
            "symptom": (
                "FATAL: remaining connection slots are reserved for non-replication superuser connections. "
                "billing-worker pods failing health checks with psycopg2.OperationalError."
            ),
            "root_cause": (
                "Unbounded SQLAlchemy connection pool per pod (pool_size=25) after horizontal autoscaler "
                "scaled billing-worker from 4 to 18 replicas during month-end invoicing."
            ),
            "winning_fix": (
                "Routed billing-worker through PgBouncer transaction pooling on port 6432 and reduced "
                "SQLAlchemy pool_size=5, max_overflow=2."
            ),
            "failed_attempts": (
                "Restarting billing-worker pods only gave 90 seconds of relief before HPA scaled back up. "
                "Increasing max_connections in Postgres without PgBouncer caused high context-switch CPU thrash."
            ),
            "timestamp": _days_ago(58, 2, 15),
        },
        {
            "alert_title": "Redis cache stampede on product-catalog-service",
            "service_name": "redis-catalog",
            "symptom": (
                "p99 latency spiked from 18ms to 4,200ms on GET /api/v1/products/featured; "
                "origin Postgres read-replica CPU hit 99% simultaneously."
            ),
            "root_cause": (
                "Synchronized 1-hour TTL expiration on top 500 homepage product keys triggered "
                "thousands of concurrent cache misses hitting Postgres at once."
            ),
            "winning_fix": (
                "Enabled probabilistic early expiration (XFetch) and added +/- 15% random TTL jitter "
                "with Redis singleflight mutex lock on cache rebuild."
            ),
            "failed_attempts": (
                "Simply flushing Redis worsened the stampede. Doubling read-replica instance size "
                "still saturated IOPS during the thundering herd window."
            ),
            "timestamp": _days_ago(52, 18, 45),
        },
        {
            "alert_title": "Kubernetes OOMKill loop on pdf-renderer deployment",
            "service_name": "pdf-renderer",
            "symptom": (
                "Exit Code 137 (OOMKilled) across 6/6 pods in namespace prod-docs. "
                "Invoice export queue backed up by 14,000 jobs."
            ),
            "root_cause": (
                "Headless Chromium instances inside pdf-renderer were not closing browser contexts "
                "after malformed HTML templates threw uncaught exceptions, leaking ~180MB per job."
            ),
            "winning_fix": (
                "Wrapped page.pdf() in try/finally browser.close(), added --max-old-space-size=512, "
                "and set container memory limit to 1536Mi with worker recycle every 50 jobs."
            ),
            "failed_attempts": (
                "Bumping Kubernetes memory limit from 512Mi to 1Gi only delayed the OOMKill by 20 minutes."
            ),
            "timestamp": _days_ago(47, 11, 10),
        },
        {
            "alert_title": "Kafka consumer lag exceeding 2.5M messages on fraud-scorer",
            "service_name": "kafka-fraud-pipeline",
            "symptom": (
                "Consumer group fraud-scorer-v2 lag climbed to 2,540,000 on topic payment.events. "
                "Alert: Rebalance storm detected every 45 seconds."
            ),
            "root_cause": (
                "A downstream ML feature store timeout caused message processing to exceed "
                "max.poll.interval.ms (300s), triggering continuous consumer group rebalances."
            ),
            "winning_fix": (
                "Set max.poll.records=25 (down from 500), increased max.poll.interval.ms=600000, "
                "and added a 400ms circuit-breaker timeout on feature-store lookups."
            ),
            "failed_attempts": (
                "Adding more consumer pods failed because topic only had 12 partitions and extra pods "
                "remained idle while exacerbating rebalance coordination overhead."
            ),
            "timestamp": _days_ago(41, 9, 20),
        },
        {
            "alert_title": "Expired internal mTLS certificate breaking auth-gateway",
            "service_name": "auth-gateway",
            "symptom": (
                "503 Service Unavailable on all internal gRPC calls from api-edge to auth-gateway: "
                "x509: certificate has expired or is not yet valid."
            ),
            "root_cause": (
                "cert-manager ClusterIssuer failed to renew the intermediate CA secret because "
                "an old NetworkPolicy blocked cert-manager webhook egress to Vault."
            ),
            "winning_fix": (
                "Updated NetworkPolicy to allow cert-manager namespace egress to vault:8200, "
                "triggered `cmctl renew auth-gateway-tls`, and rolled auth-gateway pods."
            ),
            "failed_attempts": (
                "Restarting auth-gateway pods did not reload a new cert because the Kubernetes Secret "
                "itself still held the expired certificate."
            ),
            "timestamp": _days_ago(36, 3, 5),
        },
        {
            "alert_title": "Cascading microservice timeouts from inventory-grpc to order-api",
            "service_name": "order-api",
            "symptom": (
                "order-api returning 504 Gateway Timeout on POST /v2/orders. Envoy upstream_rq_time "
                "peaked at 30,000ms; thread pool exhausted."
            ),
            "root_cause": (
                "inventory-grpc had a missing composite index on (warehouse_id, sku_id) after a schema "
                "migration, causing full table scans; order-api lacked per-call timeouts and retried 5x."
            ),
            "winning_fix": (
                "Created index CONCURRENTLY on inventory(warehouse_id, sku_id), set 800ms gRPC deadline "
                "on order-api, and disabled retries on non-idempotent reserve calls."
            ),
            "failed_attempts": (
                "Scaling order-api replicas tripled the retry storm against inventory-grpc and prolonged recovery."
            ),
            "timestamp": _days_ago(31, 16, 40),
        },
        {
            "alert_title": "DNS resolution failures (CoreDNS conntrack exhaustion)",
            "service_name": "coredns",
            "symptom": (
                "Intermittent EAI_AGAIN / Temporary failure in name resolution across Node.js microservices "
                "in cluster prod-us-east-1."
            ),
            "root_cause": (
                "ndots:5 default in Kubernetes caused 4-8x DNS queries per external call, exhausting "
                "nf_conntrack_max table on worker nodes during traffic surge."
            ),
            "winning_fix": (
                "Deployed NodeLocal DNSCache DaemonSet and configured ndots:2 in pod dnsConfig."
            ),
            "failed_attempts": (
                "Scaling CoreDNS deployment from 3 to 10 replicas did not help because packet drops "
                "occurred in kernel conntrack before reaching CoreDNS pods."
            ),
            "timestamp": _days_ago(27, 13, 15),
        },
        {
            "alert_title": "Elasticsearch JVM GC pause causing search-api 502s",
            "service_name": "search-api",
            "symptom": (
                "search-api throwing 502 Bad Gateway; Elasticsearch data-node-03 unresponsive for 28s "
                "with G1GC Old Gen collection taking 19s."
            ),
            "root_cause": (
                "Unbounded wildcard regex queries (`*sku*`) from a new merchandising dashboard consumed "
                "fielddata cache and triggered stop-the-world JVM GC pauses."
            ),
            "winning_fix": (
                "Disabled leading wildcards in search-api query validator, cleared fielddata cache, "
                "and capped indices.breaker.fielddata.limit to 20%."
            ),
            "failed_attempts": (
                "Force-restarting data-node-03 caused shard relocation storm that degraded the remaining nodes."
            ),
            "timestamp": _days_ago(22, 20, 5),
        },
        {
            "alert_title": "Webhook worker deadlocked on PostgreSQL advisory locks",
            "service_name": "webhook-dispatcher",
            "symptom": (
                "webhook-dispatcher throughput dropped to 0 msg/sec; pg_stat_activity shows 40+ "
                "sessions waiting on ShareLock / pg_advisory_lock."
            ),
            "root_cause": (
                "Session-level pg_advisory_lock was acquired inside a transaction that later rolled back "
                "on HTTP 429, leaving the lock held on the pooled connection."
            ),
            "winning_fix": (
                "Switched to pg_advisory_xact_lock (transaction-scoped) and terminated idle-in-transaction "
                "sessions older than 30s."
            ),
            "failed_attempts": (
                "Deploying a hotfix without terminating existing backend PIDs left orphaned locks active."
            ),
            "timestamp": _days_ago(16, 10, 50),
        },
        {
            "alert_title": "S3 presigned URL 403 SignatureDoesNotMatch after IAM role rotation",
            "service_name": "media-upload-service",
            "symptom": (
                "Mobile clients receiving 403 SignatureDoesNotMatch on PUT uploads to s3://prod-user-media."
            ),
            "root_cause": (
                "STS temporary credentials cached in-memory for 6 hours expired before the 15-minute "
                "presigned URL validity window when IRSA token rotated."
            ),
            "winning_fix": (
                "Refactored S3 client singleton to use AWS SDK default credential provider chain with "
                "automatic STS refresh instead of caching static credentials at startup."
            ),
            "failed_attempts": (
                "Updating S3 bucket CORS policy had no effect because failure was STS token expiry."
            ),
            "timestamp": _days_ago(11, 15, 30),
        },
        {
            "alert_title": "Nginx Ingress 413 Request Entity Too Large on mobile telemetry",
            "service_name": "telemetry-ingest",
            "symptom": (
                "Spike in HTTP 413 errors on POST /v1/telemetry/batch after iOS app v4.12 release."
            ),
            "root_cause": (
                "iOS v4.12 batched offline crash logs up to 4.5MB per payload, exceeding Ingress "
                "default proxy-body-size of 1m."
            ),
            "winning_fix": (
                "Set nginx.ingress.kubernetes.io/proxy-body-size: 10m on telemetry-ingest Ingress "
                "and enabled gzip request decompression."
            ),
            "failed_attempts": (
                "Increasing FastAPI worker timeout did not help because Nginx rejected requests before "
                "proxying to the backend."
            ),
            "timestamp": _days_ago(7, 8, 40),
        },
        {
            "alert_title": "Redis eviction storm breaking user-session-service",
            "service_name": "user-session-service",
            "symptom": (
                "Users randomly logged out every 2-3 minutes; Redis evicted_keys metric jumped to "
                "12,000/sec with maxmemory-policy allkeys-lru."
            ),
            "root_cause": (
                "A debug feature flag accidentally wrote full 120KB JWT + permission trees to the same "
                "Redis cluster without TTL, crowding out active session keys."
            ),
            "winning_fix": (
                "Disabled debug-session-dump flag, ran SCAN + UNLINK on debug:* keys, and isolated "
                "session store onto a dedicated volatile-ttl Redis instance."
            ),
            "failed_attempts": (
                "Switching maxmemory-policy to noeviction caused immediate OOM write errors across login endpoints."
            ),
            "timestamp": _days_ago(3, 19, 10),
        },
    ]


DEMO_SCENARIOS: List[Dict[str, Any]] = [
    {
        "id": "demo-step-1",
        "label": "Step 1: Novel DB Connection Outage",
        "badge": "Interaction 1 (Before Learning)",
        "description": (
            "Submit a brand-new postgres-primary connection slot exhaustion alert. "
            "With no prior memory of analytics-worker, the agent gives generic Postgres advice. "
            "Then resolve it with the analytics-worker cron fix to teach Hindsight!"
        ),
        "alert_title": "FATAL: remaining connection slots reserved",
        "service": "postgres-primary",
        "error_log": (
            "2026-12-16 14:22:09 UTC [4821] FATAL: remaining connection slots are reserved "
            "for non-replication superuser connections | Active connections: 100/100 | "
            "Top client: 10.24.18.92 (idle in transaction: 14m)"
        ),
        "suggested_resolution": {
            "root_cause": (
                "analytics-worker cron job runs unpaginated full-table queries every 15 minutes, "
                "opening 140+ leaked connections against postgres-primary."
            ),
            "resolution_steps": (
                "1. Terminate offending PIDs: SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                "WHERE application_name = 'analytics-worker';\n"
                "2. Kill runaway analytics-worker cron pod and cap its DB pool at max 20 connections.\n"
                "3. Route analytics-worker reads to postgres-read-replica."
            ),
            "failed_attempts": (
                "Restarting postgres-primary only cleared connections for 15 minutes until the next "
                "cron trigger; bumping max_connections without capping analytics-worker caused OOM."
            ),
        },
    },
    {
        "id": "demo-step-2",
        "label": "Step 2: Cascading Checkout 504 Timeout",
        "badge": "Interaction 2 (Smart Recall)",
        "description": (
            "Days later, checkout-service throws 504 Gateway Timeout on POST /api/v1/orders with NO mention "
            "of Postgres or analytics. Watch Hindsight connect checkout-service -> postgres-primary -> analytics-worker!"
        ),
        "alert_title": "504 Gateway Timeout on POST /api/v1/orders",
        "service": "checkout-service",
        "error_log": (
            "upstream request timeout after 30000ms at OrderRepository.createOrder (order.repo.ts:142) "
            "-> upstream: pg-pool-writer:5432 -> Error: timeout exceeded when trying to connect"
        ),
        "suggested_resolution": None,
    },
    {
        "id": "demo-redis-stampede",
        "label": "Historical Match: Redis Latency Spike on Catalog",
        "badge": "Seeded Memory Test",
        "description": (
            "Test recall against the seeded historical incidents: product-catalog-service p99 latency "
            "spike with origin read-replica CPU at 99%."
        ),
        "alert_title": "High p99 latency on GET /api/v1/products/featured",
        "service": "product-catalog-service",
        "error_log": (
            "2026-12-16T18:00:01Z WARN  [product-catalog-service] p99 latency=3950ms on GET /api/v1/products/featured\n"
            "2026-12-16T18:00:03Z ERROR [redis-catalog] cache_miss_rate=94.5% (baseline 3.2%)\n"
            "2026-12-16T18:00:05Z CRITICAL [postgres-read-replica] CPU utilization 98.7%, active_queries=312"
        ),
        "suggested_resolution": None,
    },
]
