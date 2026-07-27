from __future__ import annotations

import logging

from rq import Worker

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.core.queue import EMAIL_QUEUE, RESUME_QUEUE, get_queue, get_redis

logger = logging.getLogger(__name__)


def main() -> None:
    configure_logging()
    settings = get_settings()
    logger.info("Worker starting; ai-service at %s", settings.ai_service_url)

    # Emails are listed first so a notification is not stuck behind a long
    # resume batch — RQ drains queues in the order given.
    queues = [get_queue(EMAIL_QUEUE), get_queue(RESUME_QUEUE)]
    Worker(queues, connection=get_redis()).work(with_scheduler=True)


if __name__ == "__main__":
    main()
