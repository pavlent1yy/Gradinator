#!/bin/sh
set -eu
java -jar "$MODULE"/target/"$MODULE"-*.jar > /tmp/schema.log 2>&1 &
app_pid=$!
trap 'kill "$app_pid" 2>/dev/null || true; wait "$app_pid" 2>/dev/null || true' EXIT
for attempt in $(seq 1 90); do
  status=$(curl -s -o /dev/null -w '%{http_code}' "$CHECK_URL" || true)
  if [ "$status" = "$EXPECTED_STATUS" ]; then
    echo "Production migrations and Hibernate validation passed: $MODULE"
    exit 0
  fi
  if ! kill -0 "$app_pid" 2>/dev/null; then
    cat /tmp/schema.log
    exit 1
  fi
  sleep 2
done
cat /tmp/schema.log
exit 1
