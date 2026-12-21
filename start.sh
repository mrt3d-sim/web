#!/bin/sh
# An image for hosting is built for the stand-in domain base-domain.invalid; the real one comes from BASE_DOMAIN when the container starts.
# With CMS_URL the site follows the latest release of cms: it is built again in the container and copied over /www (ADR 0016).
set -eu

# $1: a folder of the site.
domain() {
  files=$(grep -rl 'base-domain\.invalid' "$1" || true)
  [ -z "$files" ] && return 0
  case ${BASE_DOMAIN:-} in
    '' | *[!a-z0-9.-]*) echo "start: BASE_DOMAIN must be a domain in lower case, like sim.example.org" >&2; return 1 ;;
  esac
  printf '%s\n' "$files" | xargs sed -i "s/base-domain\.invalid/$BASE_DOMAIN/g"
}

# Copies a built site over /www. Each file by a rename, so nobody gets half of one; the pages after what they use, and
# bundle.sha256, which cms reads, last. shortcut: files that a release no longer has stay; none goes when only content changes.
publish() (
  cd "$1" || exit 1
  { find . -type f ! -name '*.html' ! -name bundle.sha256; find . -type f -name '*.html'; echo ./bundle.sha256; } | while read -r f; do
    cmp -s "$f" "/www/$f" && continue
    mkdir -p "$(dirname "/www/$f")" && cp "$f" "/www/$f.new" && mv "/www/$f.new" "/www/$f" || exit 1
  done
)

follow() {
  set +e
  cd /app || return
  failed='' said=''
  while sleep "${WEB_LIVE_SECONDS:-30}"; do
    if ! problem=$(node scripts/content-pull.ts 2>&1 >/dev/null); then
      # cms may be down for a while; once is enough to say so.
      [ "$problem" = "$said" ] || echo "live: $problem; the site stays as it is" >&2
      said=$problem
      continue
    fi
    said=''
    sha=$(sha256sum src/content/bundle.json | cut -d' ' -f1)
    [ "$sha" = "$(cat /www/bundle.sha256)" ] || [ "$sha" = "$failed" ] && continue
    if node_modules/.bin/astro build >/tmp/build.log 2>&1 && domain dist && publish dist; then
      echo "live: the site shows the release with sha256 $sha"
    else
      failed=$sha
      echo "live: the release with sha256 $sha did not build; the site stays as it is" >&2
      tail -n 20 /tmp/build.log >&2
    fi
  done
}

domain /www
if [ -n "${CMS_URL:-}" ]; then follow & fi
exec busybox-extras httpd -f -p 4321 -h /www -c /etc/httpd.conf
