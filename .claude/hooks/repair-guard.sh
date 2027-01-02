#!/bin/bash
# PreToolUse hook of the daily repair session.
# Only that session has REPAIR_SESSION=1. Every other session goes on as if this file was not here.
[ "${REPAIR_SESSION:-}" = "1" ] || exit 0

# Exit 2 is the only answer that stops a step, so everything that is not a clear yes becomes one.
node "$(dirname "${BASH_SOURCE[0]}")/repair-guard.mjs" || exit 2
