from __future__ import annotations

from functools import lru_cache

from redis import Redis
from rq import Queue

from app.core.config import get_settings

RESUME_QUEUE = "resumes"
EMAIL_QUEUE = "emails"


@lru_cache(maxsize=1)
def get_redis() -> Redis:
    return Redis.from_url(get_settings().redis_url)


@lru_cache(maxsize=None)
def get_queue(name: str = RESUME_QUEUE) -> Queue:
    # Resume processing is model-bound and can run for a minute or two per CV;
    # email sends are fast but should not hang on an unreachable SMTP host.
    timeout = 900 if name == RESUME_QUEUE else 120
    return Queue(name, connection=get_redis(), default_timeout=timeout)
