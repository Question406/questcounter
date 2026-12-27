#!/usr/bin/env bash
# Run only in an isolated Linux builder. All Docker resources use unique names.
set -euo pipefail
image=questcounter-preview:${GITHUB_RUN_ID:-local}
volume=$(docker volume create)
container=
cleanup() {
  if [[ -n "$container" ]]; then docker rm -f "$container" >/dev/null; fi
  docker volume rm "$volume" >/dev/null
}
trap cleanup EXIT
TRACKER_TOKEN=$(openssl rand -hex 24)
export TRACKER_TOKEN
docker compose config --quiet
docker buildx build --platform linux/amd64 --build-arg BINARY_FROM=prebuilt --load -t "$image" .
docker buildx build --platform linux/arm64 --build-arg BINARY_FROM=prebuilt --output type=oci,dest="$RUNNER_TEMP/arm64.tar" .
start_board() {
  container=$(docker run -d --read-only --tmpfs /tmp --cap-drop ALL -e TRACKER_TOKEN \
    --mount "type=volume,source=$volume,target=/data" "$image")
  for _ in {1..30}; do
    if docker exec "$container" board doctor 2>/dev/null; then return; fi
    sleep 1
  done
  docker logs "$container"
  exit 1
}
start_board
docker exec "$container" board call create_project '{"name":"Volume test"}' >/dev/null
docker stop "$container" >/dev/null
docker rm "$container" >/dev/null
container=
start_board
docker exec "$container" board get /api/projects | jq -e 'any(.[]; .name=="Volume test")'
