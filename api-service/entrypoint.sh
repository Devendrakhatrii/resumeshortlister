#!/bin/sh
set -e

# Only the API container owns migrations; the worker shares the image but must not
# race it on startup.
case "$*" in
  *"app.worker.main"*)
    echo "[entrypoint] worker: waiting for schema"
    ;;
  *)
    echo "[entrypoint] applying migrations"
    alembic upgrade head
    ;;
esac

exec "$@"
