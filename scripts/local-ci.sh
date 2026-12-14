#!/usr/bin/env bash
# The cloud CI (.github/workflows/ci.yml), run on this laptop before every push of test/yukthix-main (founder, 10 Dec 2026).
# Every step runs one after another (heavy steps never in parallel), each on a throwaway database `examapp_ci` that is
# dropped and recreated with the CI role layout. The working database (examapp_org) is never touched, and prisma
# migrate reset/dev/diff are never used against it.
#   bash scripts/local-ci.sh            # everything
#   bash scripts/local-ci.sh unit e2e   # only the named groups: static unit build migrations e2e web a11y
#   API_SHARDS="2" WEB_SHARDS="3" bash scripts/local-ci.sh e2e web   # rerun only some shards
# Logs: .ci-local/<step>.log; summary at the end; exit 1 if any step failed.
# Not run here: the yx-ui visual screenshots (Linux baselines; the cloud run checks them) and npm audit's network gate
# when offline.
set -u
cd "$(dirname "$0")/.."
ROOT=$(pwd)
LOG="$ROOT/.ci-local"; mkdir -p "$LOG"
GROUPS_WANTED="${*:-static unit build migrations e2e web a11y}"
want() { case " $GROUPS_WANTED " in *" $1 "*) return 0;; esac; return 1; }
PG=exam-app-pg-postgres-1
DB=examapp_ci
export NODE_OPTIONS=--max-old-space-size=6144

# The CI roles already exist in the local Postgres (docker/postgres/init/01-roles.sh); take their passwords from the API's .env.
url() { grep -E "^$1=" apps/api/.env | head -1 | sed -E 's/^[^=]+="?([^"]*)"?$/\1/'; }
APP_URL=$(url DATABASE_URL); OWNER_URL=$(url MIGRATION_DATABASE_URL)
swapdb() { echo "$1" | sed -E "s#/[A-Za-z0-9_]+\?#/$DB?#"; }
export DATABASE_URL=$(swapdb "$APP_URL") MIGRATION_DATABASE_URL=$(swapdb "$OWNER_URL")
export E2E_DATABASE_URL="$DATABASE_URL" REDIS_URL=redis://localhost:6379/9 E2E_REDIS_URL=redis://localhost:6379/9
for n in ORG_SECRETS_ENCRYPTION_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET CANDIDATE_JWT_ACCESS_SECRET CANDIDATE_JWT_REFRESH_SECRET INTERNAL_SERVICE_SECRET; do
  export "$n=$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("hex"))')"
done

PASS=(); FAIL=()
busy() { powershell -NoProfile -File scripts/heavy-count.ps1 | tr -dc "0-9"; }
waitfree() { # one heavy job on the laptop at a time: wait (bounded, 30 min) for the builders' jest/vitest/tsc to finish
  for i in $(seq 1 90); do n=$(busy); [ "${n:-0}" -eq 0 ] 2>/dev/null && return 0; sleep 20; done; echo "   (still busy after 30 min; going on)"; }
step() { # step <name> <command...>
  local name=$1; shift
  waitfree
  local t0=$SECONDS
  echo "== $name"
  if (eval "$*") >"$LOG/$name.log" 2>&1; then PASS+=("$name ($((SECONDS - t0))s)"); echo "   pass"
  else FAIL+=("$name"); echo "   FAIL (see .ci-local/$name.log)"; tail -n 15 "$LOG/$name.log" | sed 's/^/   | /'; fi
}

freshdb() { # drop and recreate examapp_ci with the CI role layout, then migrate (and seed when asked)
  docker exec -i $PG psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q <<SQL || return 1
DROP DATABASE IF EXISTS $DB WITH (FORCE);
CREATE DATABASE $DB OWNER examapp_owner;
REVOKE ALL ON DATABASE $DB FROM PUBLIC;
GRANT CONNECT ON DATABASE $DB TO app_runtime;
SQL
  docker exec -i $PG psql -v ON_ERROR_STOP=1 -U postgres -d $DB -q -c "ALTER SCHEMA public OWNER TO examapp_owner; REVOKE ALL ON SCHEMA public FROM PUBLIC;" || return 1
  redis-cli -n 9 FLUSHDB >/dev/null 2>&1 || docker exec exam-app-pg-redis-1 redis-cli -n 9 FLUSHDB >/dev/null
  (cd apps/api && npx prisma migrate deploy) || return 1
  if [ "${1:-}" = seed ]; then (cd apps/api && npx prisma db seed) || return 1; fi
  if [ "${2:-}" = twice ]; then (cd apps/api && npx prisma db seed) || return 1; fi
}

stopstack() { for p in 3620 3621 3622 3623 3624; do
  pid=$(netstat -ano | grep -E "[:.]$p\s.*LISTENING" | awk '{print $NF}' | head -1)
  [ -n "$pid" ] && taskkill //PID "$pid" //T //F >/dev/null 2>&1; done; return 0; }

step prisma-generate "npx prisma generate --schema=apps/api/prisma/schema.prisma && npm run build --workspace=packages/shared"

if want static; then
  step kit-design-guard "node --test scripts/kit-design-guard.test.mjs && node scripts/kit-design-guard.mjs"
  step tsc-api "cd apps/api && npx tsc --noEmit -p ."
  step tsc-yx-ui "cd packages/yx-ui && npx tsc --noEmit -p ."
  step tsc-web "cd apps/web && npx tsc --noEmit -p ."
  step gitleaks "MSYS_NO_PATHCONV=1 docker run --rm -v '$ROOT:/repo' -v '$ROOT/.gitleaksignore:/ign' ghcr.io/gitleaks/gitleaks:latest git /repo --log-opts='origin/main..HEAD' --no-banner --gitleaks-ignore-path /ign 2>&1 | tee /dev/stderr | grep -q 'no leaks found'"
fi

if want unit; then
  step db-seed-twice "freshdb seed twice"
  step rls-isolation "cd apps/api && npx jest --config ./test/jest-e2e.json --runInBand rls-isolation tenant-isolation email-sender-rls soft-delete-for-tenant"
  step unit-shared "npm run test:shared -- --maxWorkers=2"
  step unit-api "npm run test:api -- --maxWorkers=2"
  step unit-exam-runtime "npm run test:exam-runtime -- --maxWorkers=2"
  step unit-web "npm run test:web -- --maxWorkers=2"
  step unit-yx-ui "npm run test --workspace=packages/yx-ui -- --maxWorkers=2"
  step affordance "npm run test:affordance --workspace=packages/yx-ui"
fi

if want build; then
  step build-api "npm run build --workspace=apps/api"
  step build-exam-runtime "npm run build --workspace=apps/exam-runtime"
  step build-web "NEXT_PUBLIC_API_BASE=http://localhost:3621/api/v1 NEXT_PUBLIC_EXAM_RUNTIME_API_BASE=http://localhost:3623/api/v1 npm run build --workspace=apps/web"
  step npm-audit "npm audit --audit-level=high"
fi

if want migrations; then
  step migrations-empty-db "freshdb && cd apps/api && npx prisma migrate status"
fi

if want e2e; then
  for s in ${API_SHARDS:-1 2 3 4 5 6 7 8}; do
    step "api-e2e-$s" "freshdb seed && cd apps/api && NODE_OPTIONS=--max-old-space-size=4096 npx jest --config ./test/jest-e2e.json --maxWorkers=2 --forceExit --shard=$s/8"
  done
fi

if want web; then
  export E2E_WEB_PORT=3620 E2E_API_PORT=3621 E2E_RUNTIME_PORT=3623 WEB_BASE_URL=http://localhost:3620
  export NEXT_PUBLIC_API_BASE=http://localhost:3621/api/v1 NEXT_PUBLIC_EXAM_RUNTIME_API_BASE=http://localhost:3623/api/v1
  export E2E_BROWSER_CHANNEL=chrome E2E_API_BASE=http://localhost:3621/api/v1 E2E_API_ORIGIN=http://localhost:3621 E2E_LOG_DIR="$LOG/web-e2e-logs"
  # As the cloud job: the mail-in walk-through (service-desk-channels.spec.ts) publishes its DKIM/DMARC records in this
  # file and the API reads them; unset, the API asked real DNS for *.test and the mail never became a ticket in 60 s.
  export E2E_DEV_DNS="$(cygpath -m "$LOG")/yx-desk-e2e-dns.json"
  for s in ${WEB_SHARDS:-1 2 3 4}; do
    stopstack
    step "web-e2e-$s" "freshdb seed && sh scripts/e2e-stack.sh && cd apps/web && npx playwright test --shard=$s/4 --workers=1"
    stopstack
  done
fi

if want a11y; then
  step storybook-build "cd packages/yx-ui && npx storybook build --quiet"
  step yx-ui-a11y "cd packages/yx-ui && npx playwright test tests/a11y.spec.ts"
fi

echo; echo "Passed: ${#PASS[@]}"; printf '  %s\n' "${PASS[@]}"
if [ ${#FAIL[@]} -gt 0 ]; then echo "FAILED: ${#FAIL[@]}"; printf '  %s\n' "${FAIL[@]}"; exit 1; fi
echo "ALL GREEN"
