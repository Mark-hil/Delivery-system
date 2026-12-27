#!/bin/sh
set -eu

max_attempts=6
attempt=1

while [ "$attempt" -le "$max_attempts" ]; do
  output_file="$(mktemp)"

  if npx prisma migrate deploy --config prisma7.config.ts >"$output_file" 2>&1; then
    cat "$output_file"
    rm -f "$output_file"
    exec node dist/main
  else
    status=$?
  fi

  cat "$output_file" >&2

  if ! grep -q 'P1002' "$output_file" ||
    ! grep -qi 'advisory lock' "$output_file" ||
    [ "$attempt" -eq "$max_attempts" ]; then
    rm -f "$output_file"
    exit "$status"
  fi

  rm -f "$output_file"
  attempt=$((attempt + 1))
  echo "Prisma migration lock timed out; retrying in 5 seconds ($attempt/$max_attempts)." >&2
  sleep 5
done
