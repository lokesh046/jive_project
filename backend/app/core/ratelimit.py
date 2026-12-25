import logging
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from app.core.config import settings

log = logging.getLogger(__name__)


def client_ip(request: Request) -> str:
    if settings.trust_proxy:
        # Each trusted proxy appends the address it saw, so the real client is `hops` entries from the end;
        # anything earlier was supplied by the client and cannot be trusted.
        fwd = request.headers.get("x-forwarded-for", "")
        if settings.debug_client_ip:
            log.warning("client-ip debug xff=%r peer=%s", fwd, request.client.host if request.client else None)
        parts = [p.strip() for p in fwd.split(",") if p.strip()]
        if parts:
            return parts[max(0, len(parts) - max(1, settings.trust_proxy_hops))]
    return request.client.host if request.client else "unknown"


class RateLimiter:
    """Sliding-window limiter, per client IP. In-memory: counts are per server process."""

    def __init__(self, limit: int, window_seconds: int, name: str):
        self.limit, self.window, self.name = limit, window_seconds, name
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def __call__(self, request: Request) -> None:
        key, now = client_ip(request), time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                retry = max(1, int(self.window - (now - q[0])))
                raise HTTPException(429, "Too many requests. Please slow down.", headers={"Retry-After": str(retry)})
            q.append(now)
            if len(self._hits) > 10_000:  # bound memory
                for k in [k for k, v in self._hits.items() if not v or now - v[-1] > self.window]:
                    del self._hits[k]


login_limiter = RateLimiter(10, 60, "login")
upload_limiter = RateLimiter(20, 60, "upload")
public_limiter = RateLimiter(120, 60, "public")
click_limiter = RateLimiter(30, 60, "click")
contact_limiter = RateLimiter(5, 600, "contact")
ALL = (login_limiter, upload_limiter, public_limiter, click_limiter, contact_limiter)
