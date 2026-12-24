#!/usr/bin/env bash
# ADR 0016: the image follows the latest release of cms without a new image, and keeps it when cms stops.
# A stand-in cms serves the bundle of the repo with another subtitle. Needs docker, curl and jq; run from the repo root.
# Usage: bash scripts/live-check.sh <image>
set -euo pipefail
image=$1
name=web-live-check
port=${LIVE_CHECK_PORT:-4329}
cleanup() {
  docker rm -f "$name-cms" "$name" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

lede='Rilis baru dari cms'
release=$(jq -c --arg lede "$lede" '.texts["hero.lede"].id = $lede' src/content/bundle.json)
sha=$(printf '%s' "$release" | sha256sum | cut -d' ' -f1)
docker network create "$name" >/dev/null
docker run -d --name "$name-cms" --network "$name" -e RELEASE="$release" --entrypoint node "$image" -e '
  const bytes = Buffer.from(process.env.RELEASE);
  const etag = `"${require("crypto").createHash("sha256").update(bytes).digest("hex")}"`;
  require("http").createServer((_, res) => res.writeHead(200, { ETag: etag, "Content-Type": "application/json" }).end(bytes)).listen(8082);' >/dev/null
docker run -d --name "$name" --network "$name" -p "127.0.0.1:$port:4321" \
  -e BASE_DOMAIN=sim.example.test -e CMS_URL="http://$name-cms:8082" -e WEB_LIVE_SECONDS=2 "$image" >/dev/null

page() { curl -fsS "http://127.0.0.1:$port/"; }
before=$(curl -fsS --retry 10 --retry-all-errors --retry-delay 1 "http://127.0.0.1:$port/og.png" | sha256sum)
for _ in $(seq 90); do
  [ "$(curl -fsS "http://127.0.0.1:$port/bundle.sha256" || true)" = "$sha" ] && break
  sleep 2
done
html=$(page)
grep -qF "$lede" <<<"$html" || { echo "the new release is not on the page"; docker logs "$name"; exit 1; }
grep -qF '<link rel="canonical" href="https://sim.example.test/">' <<<"$html"
[ "$(curl -fsS "http://127.0.0.1:$port/og.png" | sha256sum)" != "$before" ] || { echo "og.png is the old one"; exit 1; }
if docker exec "$name" grep -rlE 'base-domain\.invalid|//localhost' /www; then exit 1; fi

docker stop "$name-cms" >/dev/null
sleep 6
grep -qF "$lede" <<<"$(page)" || { echo "the page lost the release when cms stopped"; exit 1; }
docker logs "$name" 2>&1 | grep -F 'live: '
echo "live-check: the release came and stayed"
