# The Daily Glenn pipeline: ingest, build, backup and the scheduler all run from this image.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    TZ=Europe/Stockholm HOME=/home/app \
    HF_HOME=/models AGY_CLI_DISABLE_AUTO_UPDATE=1 DISABLE_AUTOUPDATER=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends git openssh-client postgresql-client ca-certificates tzdata nodejs npm \
 && rm -rf /var/lib/apt/lists/*

# CPU-only torch first, so sentence-transformers doesn't pull CUDA wheels.
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch
COPY pipeline/requirements.txt /tmp/requirements.txt
RUN pip install -r /tmp/requirements.txt

# AI CLIs, pinned; update deliberately. Claude Code is the primary backend (DECISIONS D-012),
# logged in with CLAUDE_CODE_OAUTH_TOKEN from .env; agy (host binary, mounted) and Gemini CLI are fallbacks.
RUN npm install -g @google/gemini-cli@0.73.0 @anthropic-ai/claude-code@2.1.346 && npm cache clean --force

# HOME and the model cache are volumes/bind mounts; make them writable for any runtime uid.
# A passwd entry for the host uid the containers run as (ssh refuses unknown uids).
ARG DG_UID=1000
ARG DG_GID=1000
RUN (getent group "$DG_GID" || groupadd -g "$DG_GID" app) \
 && useradd -u "$DG_UID" -g "$DG_GID" -d /home/app -M -s /usr/sbin/nologin app \
 && mkdir -p /home/app /models /repo /backups \
 && chown "$DG_UID:$DG_GID" /home/app /models /repo /backups

WORKDIR /app/pipeline
COPY docs/edition.schema.json /app/docs/edition.schema.json
COPY pipeline /app/pipeline
ENV PYTHONPATH=/app/pipeline

CMD ["python", "scheduler.py"]
