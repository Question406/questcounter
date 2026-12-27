# Local builds compile the checkout. Release jobs select "prebuilt" to ship
# the same verified executables as the GitHub Release.
ARG BINARY_FROM=source
FROM --platform=$BUILDPLATFORM node:26.15.1-bookworm-slim AS ui
WORKDIR /src/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM --platform=$BUILDPLATFORM golang:1.26.12-bookworm AS source
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download && go mod verify
COPY . .
COPY --from=ui /src/web/dist ./web/dist
ARG TARGETARCH
RUN GOOS=linux GOARCH=$TARGETARCH CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags="-s -w" -o /out/board ./cmd/board

FROM scratch AS prebuilt
ARG TARGETARCH
COPY release/board-linux-${TARGETARCH} /out/board

FROM ${BINARY_FROM} AS binary
FROM gcr.io/distroless/static-debian12:nonroot
LABEL org.opencontainers.image.licenses="MIT"
LABEL org.opencontainers.image.source="https://github.com/Question406/questcounter"
COPY --from=binary --chmod=0555 /out/board /usr/local/bin/board
COPY --chown=65532:65532 docker/volume/ /data/
USER 65532:65532
ENV TRACKER_DATA=/data/board TRACKER_URL=http://127.0.0.1:18728
EXPOSE 18728
HEALTHCHECK --interval=30s --timeout=8s --start-period=10s CMD ["/usr/local/bin/board", "doctor"]
ENTRYPOINT ["/usr/local/bin/board"]
CMD ["serve", "-addr", "0.0.0.0:18728"]
