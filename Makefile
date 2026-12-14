# The Daily Glenn — operator commands. Everything VPS-side runs in Docker Compose (DECISIONS D-001).
COMPOSE := docker compose
RUN     := $(COMPOSE) run --rm pipeline
DATE    ?=

.PHONY: help setup build up down restart status logs ingest edition backup check-llm agy-login test test-pipeline test-web dev web-build preview inspect psql restore screenshots check-ui

help:            ## Show this help
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-14s %s\n", $$1, $$2}'

setup:           ## First-time setup on a new server (writes .env, data dir, agy login copy)
	./deploy/setup.sh

build:           ## Build the pipeline image
	$(COMPOSE) build scheduler

up: build        ## Start db + scheduler (ingest hourly, build 05:30, backup 03:15 Stockholm)
	$(COMPOSE) up -d db scheduler

down:            ## Stop everything (data volumes are kept)
	$(COMPOSE) down

restart:         ## Restart the scheduler (e.g. after a config change: make build restart)
	$(COMPOSE) up -d --force-recreate scheduler

status:          ## Containers, next scheduled runs and the last job results
	@$(COMPOSE) ps
	@echo; $(COMPOSE) logs scheduler 2>/dev/null | grep -E "next run|RESULT" | tail -12

logs:            ## Follow scheduler logs
	$(COMPOSE) logs -f --tail=100 scheduler

ingest:          ## Fetch all feeds now
	$(RUN) python ingest.py

edition:         ## Build (and push) an edition now: make edition DATE=2026-12-11
	$(RUN) python build_edition.py $(if $(DATE),--date $(DATE))

backup:          ## Back up the database now
	$(RUN) python backup.py

check-llm:       ## Prove the LLM works from inside the running scheduler container
	$(COMPOSE) exec scheduler python check_llm.py

agy-login:       ## Re-copy the agy login after `agy` sign-in on the host (see README)
	./deploy/agy-login.sh

inspect:         ## Print clusters for tuning: make inspect DATE=2026-12-11 ARGS="--threshold 0.12"
	$(RUN) python tools/inspect_clusters.py $(if $(DATE),--date $(DATE)) $(ARGS)

psql:            ## Open a psql shell on the database
	$(COMPOSE) exec db psql -U glenn dailyglenn

restore:         ## Restore a backup: make restore FILE=dailyglenn-20261211-0315.dump
	./deploy/restore.sh $(FILE)

test: test-pipeline test-web  ## Run all tests

test-pipeline:   ## Pipeline tests (pytest, in the container, against SQLite)
	$(COMPOSE) run --rm --no-deps -v ./pipeline:/app/pipeline -v ./docs:/app/docs:ro -v ./web/src/lib:/app/web/src/lib:ro -e DATABASE_URL=sqlite:////tmp/t.db pipeline python -m pytest -q

test-web:        ## Front-end tests (vitest)
	cd web && npm test

dev:             ## Front-end dev server against the sample edition
	cd web && npm run dev

web-build:       ## Build the site into web/dist
	cd web && npm run build

preview: web-build  ## Serve web/dist + editions on 127.0.0.1:$PREVIEW_PORT (local only)
	$(COMPOSE) --profile preview up -d preview

screenshots:     ## Screenshot every screen at 393x852, 1280x720, 1440x900 into design-refs/shots (needs `make dev`)
	mkdir -p design-refs/shots .cache/playwright
	docker run --rm --network host --user $$(id -u):$$(id -g) -e HOME=/work -e BASE_URL=$(or $(BASE_URL),http://127.0.0.1:5173/daily-glenn/) \
	  -v $(CURDIR)/.cache/playwright:/work -v $(CURDIR)/web/scripts:/scripts:ro -v $(CURDIR)/design-refs/shots:/out -w /work \
	  mcr.microsoft.com/playwright:v1.66.0-noble sh -c 'npm i --silent playwright@1.66.0 >/dev/null 2>&1; cp /scripts/screenshots.mjs . && node screenshots.mjs'

check-ui:        ## Swipe, keyboard, reduced-motion and settings checks against the dev server (needs `make dev`)
	mkdir -p .cache/playwright
	docker run --rm --network host --user $$(id -u):$$(id -g) -e HOME=/work -e BASE_URL=$(or $(BASE_URL),http://127.0.0.1:5173/daily-glenn/) \
	  -v $(CURDIR)/.cache/playwright:/work -v $(CURDIR)/web/scripts:/scripts:ro -w /work \
	  mcr.microsoft.com/playwright:v1.66.0-noble sh -c 'npm i --silent playwright@1.66.0 >/dev/null 2>&1; cp /scripts/interactions.mjs . && node interactions.mjs'
