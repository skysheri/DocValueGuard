#!/usr/bin/env bash
set -eu
mkdir -p /tmp/docvalueguard-demo
cd /tmp/docvalueguard-demo
printf '%s\n' '{"limits":{"retries":3}}' > config.json
printf '%s\n' 'Retries: `3` <!-- docvalue: {"file":"config.json","pointer":"/limits/retries"} -->' > README.md
printf '\033[1;36mDocValueGuard | Documentation validation\033[0m\n\n'
printf 'Step 1: Documented value matches configuration.\n'
printf '$ node src/cli.js demo\n'
node "$REPO/src/cli.js" .
sleep 4
printf '\nStep 2: Change retry limit in the JSON file.\n'
printf '%s\n' '{"limits":{"retries":5}}' > config.json
printf '$ node src/cli.js demo\n'
set +e
node "$REPO/src/cli.js" .
status=$?
set -e
test "$status" = 1
printf '\n\033[1;33mStale documentation detected (exit 1).\033[0m\n'
sleep 5
printf '\nStep 3: Update documented value to match.\n'
printf '%s\n' 'Retries: `5` <!-- docvalue: {"file":"config.json","pointer":"/limits/retries"} -->' > README.md
printf '$ node src/cli.js demo\n'
node "$REPO/src/cli.js" .
printf '\n\033[1;32mDocumentation check passed.\033[0m\n'
sleep 5
