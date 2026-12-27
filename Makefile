GO ?= go
REVISION := $(shell git rev-parse HEAD 2>/dev/null || echo unknown)
SOURCE_TIME := $(shell git show -s --format=%cI HEAD 2>/dev/null || echo unknown)
CLI := github.com/Question406/questcounter/internal/cli
STAMP := -X=$(CLI).Revision=$(REVISION) -X=$(CLI).SourceTime=$(SOURCE_TIME)

.PHONY: build ui dev lint check test test-go browser coverage bench fuzz openapi upgrade-check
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

lint: ui
	@git ls-files -z '*.go' | xargs -0 gofmt -l | awk '{ print; bad=1 } END { exit bad }'
	$(GO) vet ./...

check: lint build
	$(GO) mod verify
	$(GO) test -race ./...
	python3 -B -m unittest discover -s scripts -p 'test_*.py'
	cd web && npm run test:unit && npm test -- tests/app/release.spec.ts

coverage:
	mkdir -p bin
	$(GO) test -coverprofile=bin/coverage.out ./internal/...
	$(GO) tool cover -html=bin/coverage.out -o bin/coverage.html
	$(GO) tool cover -func=bin/coverage.out | tail -1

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
