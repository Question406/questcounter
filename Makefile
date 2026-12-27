GO ?= go
REVISION := $(shell git rev-parse HEAD 2>/dev/null || echo unknown)
SOURCE_TIME := $(shell git show -s --format=%cI HEAD 2>/dev/null || echo unknown)
CLI := github.com/Question406/questcounter/internal/cli
STAMP := -X=$(CLI).Revision=$(REVISION) -X=$(CLI).SourceTime=$(SOURCE_TIME)

LINT_HOST := $(shell $(GO) env GOHOSTOS)-$(shell $(GO) env GOHOSTARCH)
LOCAL_LINTER := bin/tools/golangci-lint-$(LINT_HOST)
LINTER ?= $(LOCAL_LINTER)
VULNCHECK := golang.org/x/vuln/cmd/govulncheck@v1.11.0

.PHONY: build ui dev fmt fmt-check lint vuln check test test-go browser coverage bench fuzz openapi upgrade-check
build: ui
	CGO_ENABLED=0 $(GO) build -buildvcs=false -trimpath -ldflags="-s -w $(STAMP)" -o board ./cmd/board

ui:
	cd web && npm ci && npm run build

dev:
	cd web && npm ci && npm run dev

test-go:
	$(GO) test ./internal/...

test: ui
	$(GO) test ./...

browser: build
	cd web && npm test

$(LOCAL_LINTER): scripts/install-linter.sh
	bash $< $(LINT_HOST) $@

fmt: $(LINTER)
	$(LINTER) fmt ./...

fmt-check: $(LINTER)
	$(LINTER) fmt --diff ./...

lint: fmt-check ui
	$(GO) vet ./...
	$(LINTER) run ./...

vuln: ui
	$(GO) run $(VULNCHECK) ./...

check: lint build
	$(GO) mod verify
	$(GO) test -race ./...
	python3 -B -m unittest discover -s scripts -p 'test_*.py'
	cd web && npm run test:unit && npm test -- tests/app/release.spec.ts

coverage:
	mkdir -p bin
	$(GO) test -coverprofile=bin/coverage.out ./internal/...
	$(GO) tool cover -html=bin/coverage.out -o bin/coverage.html
	python3 scripts/report_coverage.py bin/coverage.out $(if $(COVERAGE_BASE),--base "$(COVERAGE_BASE)") > bin/coverage.md
	cat bin/coverage.md

bench:
	$(GO) test -run='^$$' -bench=. -benchmem ./internal/tracker ./internal/schedule

FUZZTIME ?= 10s
fuzz:
	$(GO) test -run='^$$' -fuzz='^FuzzPreview$$' -fuzztime=$(FUZZTIME) ./internal/schedule
	$(GO) test -run='^$$' -fuzz='^FuzzRelativeDate$$' -fuzztime=$(FUZZTIME) ./internal/schedule
	$(GO) test -run='^$$' -fuzz='^FuzzSnapshotImport$$' -fuzztime=$(FUZZTIME) ./internal/schema

upgrade-check:
	$(GO) test -count=1 -v ./internal/schema ./internal/storage

openapi: build
	mkdir -p bin
	./board openapi > bin/openapi.json
