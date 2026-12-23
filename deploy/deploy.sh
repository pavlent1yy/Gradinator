#!/bin/sh
set -eu

repo_dir="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
cd "$repo_dir"
health_url="${HEALTH_URL:-http://127.0.0.1:3042/api/core/schedule/groups}"
health_timeout="${HEALTH_TIMEOUT:-240}"
compose="docker compose -f compose.prod.yml"
test -f .env || { echo 'Missing production .env' >&2; exit 1; }
test -z "$(git status --porcelain --untracked-files=no)" || { echo 'Tracked production files have local changes' >&2; exit 1; }

exec 9>"$repo_dir/.deploy.lock"
flock -w 120 9 || { echo 'Another deployment is active' >&2; exit 1; }

current="$(git rev-parse HEAD)"
requested="${DEPLOY_IMAGE_TAG:-$current}"
test "$requested" = "$current" || { echo 'Image revision differs from checkout' >&2; exit 1; }
export DEPLOY_IMAGE_TAG="$requested"
for service in g-api g-core g-web; do
  revision=$(docker image inspect "gradinator-$service:$requested" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')
  test "$revision" = "$current" || { echo "Unexpected $service image revision" >&2; exit 1; }
done

$compose config --quiet

rollback="rollback-$(date +%Y%m%d%H%M%S)"
backup_dir="${DEPLOY_BACKUP_ROOT:-/home/yor/backups}/gradinator-deploy-$(date +%Y%m%d%H%M%S)"
umask 077
mkdir -p "$backup_dir/runtime/deploy"
cp .env "$backup_dir/production.env"
printf '%s\n' "$rollback" > "$backup_dir/runtime-image-tag"

previous=""
for service in g-api g-core g-web; do
  container=$($compose ps -q "$service")
  test -n "$container" || { echo "Missing previous $service container" >&2; exit 1; }
  image=$(docker inspect "$container" --format '{{.Image}}')
  revision=$(docker image inspect "$image" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')
  case "$revision" in *[!0-9a-f]*|'') echo "Missing previous $service revision" >&2; exit 1;; esac
  test "${#revision}" -eq 40 || exit 1
  if [ -n "$previous" ]; then
    test "$revision" = "$previous" || { echo 'Previous runtime images have different revisions' >&2; exit 1; }
  fi
  previous="$revision"
  docker image tag "$image" "gradinator-$service:$rollback"
done
printf '%s\n' "$previous" > "$backup_dir/previous-revision"
for file in compose.prod.yml groups.cfg deploy/init-databases.sql; do
  git show "$previous:$file" > "$backup_dir/runtime/$file"
done
if git cat-file -e "$previous:bells.yaml" 2>/dev/null; then
  git show "$previous:bells.yaml" > "$backup_dir/runtime/bells.yaml"
fi
docker compose --env-file "$backup_dir/production.env" -p gradinator -f "$backup_dir/runtime/compose.prod.yml" config --quiet
$compose exec -T postgres sh -c 'pg_dumpall -U "$POSTGRES_USER"' > "$backup_dir/database.sql"

wait_healthy() {
  deadline=$(( $(date +%s) + health_timeout ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    if curl -fsS -o /dev/null --max-time 10 "$health_url" &&
       curl -fsS -o /dev/null --max-time 10 http://127.0.0.1:3042/; then
      return 0
    fi
    sleep 5
  done
  return 1
}

if $compose up -d --no-build --pull never --remove-orphans && wait_healthy; then
  printf '%s\n' "$current" > .deployed-revision
  echo "Deployment verified: $current"
  exit 0
fi

echo "Deployment failed; restoring previous runtime images: $rollback" >&2
# Database migrations must remain backward compatible; never reset source or data.
export DEPLOY_IMAGE_TAG="$rollback"
docker compose --env-file "$backup_dir/production.env" -p gradinator -f "$backup_dir/runtime/compose.prod.yml" up -d --no-build --pull never --remove-orphans
wait_healthy || echo 'Rollback health check failed' >&2
exit 1
