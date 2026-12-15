# Automate workflow runs

A run ID identifies one execution. A workflow ID identifies the saved definition. Use the same `--user-data` profile for every command in a session. Use the standalone npm CLI on headless machines.

## Inspect and preview

```sh
pipelab workflow list --json
pipelab workflow view ./release.json --json
pipelab workflow run ./release.json --dry-run --json
pipelab workflow check ./release.json --json
```

The preview compiles the workflow without running steps, hooks, or destination account checks. Its JSON lists step IDs, dependencies, and prerequisite names. Use `--output plan.json` when you need the full local plan, including configured values and commands. `workflow check` runs the available read-only provider checks. A failed check exits nonzero. An unverifiable check calls for a manual check, and some destinations have no check. `workflow schema` prints provider, target, and field metadata.

Use connection overrides such as `--connection itch-production.apiKey=env:WORK_ITCH_KEY`. Complete provider sign-in in the selected profile before launching unattended workflows. Pass release metadata explicitly when publishing. With prompts disabled the release version defaults to `0.0.0`.

Use `--destination <id>` (repeatable, or `id:slot` for one slot) on `run`, `check` and `--dry-run` to plan and run only some destinations, for example `pipelab workflow run ./release.json --destination pipelab-cloud` to send a test build to Pipelab Cloud without shipping to your stores. Builds only the skipped destinations need are not planned. See the [CLI reference](/cli/reference#ship-to-some-destinations).

## Start and watch

Use `--detach` to return a run ID while the workflow continues in a local worker process. Save that ID and use it to inspect the run from a separate invocation.

```sh
started=$(pipelab workflow run ./release.json --detach --json --release-version 1.2.3) || exit $?
run_id=$(printf '%s\n' "$started" | jq -er '.data.runId') || exit $?
pipelab run watch "$run_id" --compact --exit-status
pipelab run view "$run_id" --json
```

The default watch view prints terminal progress and a final summary. For machine-readable progress, use `pipelab run watch "$run_id" --events --exit-status`. Each line is a JSON object with `schemaVersion`, `type`, and `data`. Step records include the latest observed step and phase states, followed by a final `result` record. Watch reads saved snapshots, so quick transitions between checks may be coalesced. With `--json` alone, watch emits just the final record. `--timeout <seconds>` stops waiting without cancelling the run.

Use `pipelab run cancel "$run_id"` to request cancellation. Watch reports the eventual outcome. Detached runs require persistence, and `--skip-persistence` runs cannot be watched from another process. A worker depends on its host staying online.

## Diagnose and retrieve outputs

```sh
pipelab run list --workflow my-workflow --status completed-with-errors --limit 5 --json
pipelab run view "$run_id" --log-failed --tail 50 --json
pipelab run artifacts "$run_id" --json   # includes each Pipelab Cloud share link
pipelab run download "$run_id" --name my-artifact --dir ./downloads --json
```

JSON commands write a single `result` or `error` object to stdout. Machine-readable modes omit the startup Cloud configuration notice. Runtime diagnostics go to stderr. Read `data.code` and `data.message` for command errors. A completed workflow with failed steps can return a result and still exit nonzero. `--no-fail-on-error` applies to that result only. `--json` skips CLI metadata prompts. Use `--no-prompt` to skip them with human-readable output.

Inspect destination outcomes before retrying. `pipelab run rerun "$run_id" --failed --dry-run --json` previews a retry of unsuccessful or unreached destinations and their dependencies. A real retry requires `--confirm-deliveries`. A failed attempt can have side effects at the destination before it reports an error. Check the destination before retrying. Retries use the original workflow definition if its fingerprint still matches, and require any original connection overrides and custom release notes to be supplied again.
