GO ?= go
.PHONY: build ui test browser
build: ui
	CGO_ENABLED=0 $(GO) build -buildvcs=false -trimpath -ldflags="-s -w" -o board ./cmd/board
ui:
	cd web && npm ci && npm run build
test: ui
	$(GO) test ./...
browser: build
	cd web && npm test
