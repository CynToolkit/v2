# CLI reference

The CLI executes saved **Release workflows** from Pipelab's user-data store or
portable Release Workflow JSON files with `pipelab workflow run <id-or-name|file>`.

While it runs, the CLI shows readable operation names such as “Build desktop app (Linux x64)” and “Upload to Steam.”

A Release workflow can build or deliver a user's game; it does not publish a
Pipelab desktop or npm release. See [Release workflows](/guide/release-workflows)
and [Release Pipelab](/contributing/releases).

Run `pipelab --help` or a command's `--help` for help. Local CLI help confirms
the registered command list; the details below follow the command registrations
and handlers.

The root command accepts `--version`, `--help`, `--no-prompt`, and `--json`; calling `pipelab` without a subcommand prints help. The npm package also installs `plab` as an executable alias.

## Commands

### Server

```text
pipelab serve
```

Starts the standalone HTTP/WebSocket server used by the UI and provider handlers.

| Option                      | Default                                                | Behavior                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-p, --port <port>`         | `33753`                                                | Port to listen on.                                                                                                                                                                             |
| `--host <host>`             | `127.0.0.1`                                            | Interface to bind.                                                                                                                                                                             |
| `--auth-token <token>`      | `PIPELAB_AUTH_TOKEN`, if set                           | Bearer or `?token=` secret for the UI this server serves. Required beyond loopback; when set, also enforced on loopback. Editors that [pair](#pair-an-editor-with-an-agent) do not use it.     |
| `--allowed-origin <origin>` | —                                                      | Origin of an editor that may pair with this agent, in addition to `https://editor.pipelab.app`. Repeat the option for several. It is also added to the built-in localhost development origins. |
| `--user-data <path>`        | `PIPELAB_USER_DATA`, if set, else the platform default | Use a custom user-data directory.                                                                                                                                                              |

The standalone CLI default is loopback-only on `127.0.0.1:33753`. Desktop bundles the CLI server and runs it as a supervised child process on port `0` (letting the OS choose a port); it loads the UI once the server reports ready, and kills anything the crashed server left running and restarts it (reloading the window).

An installed Desktop app also bundles the whole CLI, so no separate CLI install is needed: `Pipelab cli <any CLI command and options>` runs it and exits with its exit code, for example `Pipelab cli serve --port 33753`, `Pipelab cli workflow run my-workflow --dry-run` or `Pipelab cli --help`. It uses the same profile as Desktop, creates no window and starts no Desktop server, so a server started this way is not restarted if it crashes. It needs a desktop session on Linux, and on Windows the packaged app may not attach its output to the calling terminal; use the npm CLI for CI or headless machines. This internal Desktop port does not change the standalone CLI default. In production, non-loopback access requires a token; development has separate origin checks. Development requests are redirected to the UI dev server; production serves bundled UI assets, which must be present in the CLI bundle. See [architecture](/guide/architecture) for the desktop/server boundary.

### Pair an editor with an agent

```text
pipelab serve
pipelab pair [list | approve [request] | deny <request> | revoke <editor>]
```

An editor served from another origin, such as the hosted editor at `https://editor.pipelab.app`, runs your workflows on an agent that you approve once. The agent can be on this computer or on a remote machine; the steps are the same. `--allowed-origin` names another editor origin, such as a preview or a self-hosted editor, and can be repeated.

1. **Start the agent.** Run `pipelab serve` on the machine that will run your workflows. For a remote machine, keep the default `127.0.0.1` bind and put an HTTPS reverse proxy or tunnel in front of it (for Caddy: `agent.example.com { reverse_proxy 127.0.0.1:33753 }`). A hosted editor can only reach a remote agent over HTTPS; `http://127.0.0.1` on the same computer also works.
2. **Ask to pair.** In the editor, select **Connect an agent** in the "Pipelab agent not connected" notice, enter the agent's address (`http://127.0.0.1:33753` or `https://agent.example.com`) and select **Connect**. The editor shows a six-digit verification code.
3. **Approve on the agent.** The agent shows the editor's name, origin and the same code. Check that the two codes match, then press `y` in the terminal running `pipelab serve`, or run `pipelab pair approve` on the agent's machine (over SSH for a remote one). It asks for confirmation unless you pass `--yes`.

That is the only time you approve. The editor reconnects by itself on later visits and after a lost connection, with no code to enter. Pairing is per browser and per agent: another browser or another agent asks again.

`pipelab pair` lists the requests waiting for approval and the editors already paired, with when each was paired and last used. `pipelab pair deny <request>` declines a request. `pipelab pair revoke <editor>` removes an editor: it can no longer connect and an open connection ends within seconds. Use an id prefix from the list. All of them accept `--user-data <path>`, and the agent must use the same user-data directory.

How it stays safe:

- The editor creates a key that its browser cannot export and sends only the public half. The agent stores that public key, with the editor's name and origin, in `paired-editors.json` in its user-data directory (readable only by you).
- Each connection starts with a fresh random challenge that the editor signs together with its origin. Nothing replayable crosses the network, and a signature made for another origin is refused.
- The verification code is derived from the editor's key, so a request that was altered on the way shows a different code from the one on the agent.
- Only the origins you allow can ask. A request expires after five minutes, at most five can wait, and connections that do not introduce themselves are dropped. A connection can do nothing until it is paired.

An agent that cannot accept inbound connections needs a tunnel that gives it an HTTPS address, such as Tailscale or Cloudflare Tunnel; the editor only needs that address. See [Develop Pipelab](/contributing/development#try-editor-pairing-locally) to run both sides locally.

### Run a Release workflow

```text
pipelab workflow run <id-or-name|file>
```

Loads a saved workflow by ID or unique name, or reads a portable JSON file such
as `./release.json`, then executes its compiled task workflow. File workflows
do not need a saved workflow index entry or a local Connection registry.
Relative provider file and directory settings in a JSON workflow resolve from
the workflow file's directory. The `workflows` group alias is accepted.

The CLI shows a **Preparing runtime** row before workflow steps start. On a fresh profile it shows Node.js download progress, extraction, and pnpm preparation. Press Ctrl+C to request cancellation and let the CLI finish recording the run.

In an interactive terminal, running workflow tasks show a live elapsed timer
and the one live output line below the running task or active phase. After the
workflow steps finish, a final **Finalizing** row shows elapsed time while
the run record is written. The workflow name shows total elapsed time, and the
completed task list keeps each task's final duration visible. Non-interactive
output shows the final durations without repeated timer updates. Use `--verbose` to print the
full captured task logs after the run; without it, the interactive view keeps
one live output line below the running task or active phase. The workflow name also shows the wall-clock
time for the full run; this is elapsed time, not a sum of the individual task
durations.

Workflow tasks are grouped under **Source**, **Build**, and **Destinations**.
Source and build tasks are nested under their provider or profile. Destinations
with a single default slot appear directly under **Destinations**; destinations
with named or multiple slots group uploads under the destination and slot names.

| Option                             | Behavior                                                                                                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--user-data <path>`               | Use a custom user-data directory.                                                                                                                                                |
| `-o, --output <path>`              | Write the run result JSON; with `--dry-run`, write the prepared config and plan instead.                                                                                         |
| `--dry-run`                        | Validate and prepare the workflow without executing deployment tasks or destination account checks.                                                                              |
| `--detach`                         | Start a persisted run in a local worker and return its ID immediately. Cannot be combined with `--dry-run` or `--skip-persistence`.                                              |
| `--skip-persistence`               | Keep run history, run outputs, and package/cache data out of the Pipelab user-data store. They use temporary paths.                                                              |
| `--skip-preflight`                 | Run without first checking destination accounts (offline use). The run records that the checks were skipped.                                                                     |
| `--release-version <version>`      | Version to publish. Itch.io, Poki and Steam receive it. Prompted for in a terminal when omitted; otherwise defaults to `0.0.0`.                                                  |
| `--release-notes <notes>`          | Release notes for the run. Poki uses them as notes and Steam includes them in the build description. Prompted for in a terminal when omitted.                                    |
| `--fail-on-error`                  | Exit nonzero if the workflow completes with errors. This is the default; the flag is accepted for compatibility.                                                                 |
| `--no-fail-on-error`               | Exit zero even if a deployment fails. The failure is still recorded in the run result and output file.                                                                           |
| `-v, --verbose`                    | Print all captured workflow task logs after the run completes. The interactive view still shows one live output line under the running task or active phase.                     |
| `--connection <alias.field=VALUE>` | Override one provider Connection field for this run. Repeat the option for additional fields.                                                                                    |
| `--destination <id>`               | Ship only to this destination for this run, or to one slot of it as `id:slot`. Repeat the option to choose several. See [Ship to some destinations](#ship-to-some-destinations). |

Use the workflow alias and the field key defined by its provider. `env:NAME`
reads `NAME` from the environment of the client that starts the run;
`literal:VALUE` forces an exact literal, and unprefixed values are literals.
The parser splits at the first `=` and preserves the rest of the value. Literal
values can appear in shell history and process listings, so the CLI warns when
one is supplied.

```sh
pipelab workflow run release-id \
  --connection steam-release.username=env:STEAM_USERNAME
```

Steam's Connection schema contains the account username. SteamCMD uses its
cached login for that account; it prompts for password and Steam Guard only
when the cache needs authentication. See [Publish to Steam](/guide/publishing/steam#authenticate-steamcmd).

CLI workflows use aliases stored in the workflow and do not need a local
Connection registry. Connection overrides are run-scoped and do not change the
saved workflow or any Desktop binding.

### Ship to some destinations

`--destination <id>` limits one run to the destinations you name, without
editing the saved workflow. Use the destination IDs `workflow view` prints, or
`id:slot` to ship a single deployment slot of a destination. The planner then
builds only what the chosen destinations consume: a build used only by a
skipped destination does not run, and the Connections and environment values
the skipped destinations need are not required. This is the CLI side of the
editor's **Ship to this destination only** button on a destination card.

```sh
# These examples assume destinations whose IDs are pipelab-cloud, steam and itch.
pipelab workflow run release-id --destination pipelab-cloud
pipelab workflow run release-id --destination steam --destination itch:beta
pipelab workflow check release-id --destination pipelab-cloud
```

`workflow check` and `workflow run --dry-run` honor the same option. A name that
is not in the workflow, a destination or slot the workflow turned off, or a
destination this installation cannot reach (Pipelab Cloud without a Cloud
Worker) stops the run before anything starts; Pipelab never enables a
destination you disabled and never reports a successful run that shipped
nowhere. The run records the choice, and `pipelab run rerun` retries inside that
scope instead of reaching the destinations you left out.

Examples exercised by the CLI E2E suite:

```sh
pipelab workflow list --user-data <user-data-path>
pipelab workflow run "Command workflow" --user-data <user-data-path> --dry-run
pipelab workflow run <workflow-id> --user-data <user-data-path> --dry-run --output plan.json
pipelab workflow run <workflow-id> --user-data <user-data-path>
pipelab workflow run <workflow-id> --skip-persistence
pipelab workflow run ./release.json --connection itch-production.apiKey=env:WORK_ITCH_KEY
```

Use `--skip-persistence` for one-off checks when you do not need to keep run
history, outputs, or package/cache data. Run-scoped directories and Node/pnpm
runtime installs use temporary paths. Workflow configuration, credentials, and
shared provider state keep their normal paths. A file written with `--output`
remains, though artifact paths inside it will no longer exist after the run.
Workflow steps and configured destination deliveries still execute normally.

See the [Release workflow guide](/guide/release-workflows) for a GitHub
Actions example that passes a secret through an environment variable.

These forms are exercised by the release workflow E2E suite: listing by the `list` alias, resolving a saved workflow by name, writing a dry-run plan, and submitting a JSON workflow with a run-scoped Connection mapping. Workflow execution and the low-level workflow object are described in [Workflow references](/guide/workflow-references) and the [workflow runtime reference](/reference/workflow-runtime).

Enabled Build Profile hooks run as part of a normal workflow execution. A
dry-run can inspect their compiled command steps without executing them. See
the [Release workflow guide](/guide/release-workflows#workflow-sections) for
the staged working directory and run-scoped `PIPELAB_` environment variables.

### Manage workflows

```text
pipelab workflow ls
pipelab workflow view <id-or-name|file>
pipelab workflow check <id-or-name|file>
pipelab workflow schema
pipelab workflow rm <id>
```

`workflow ls` (alias `list`) prints saved workflow names and IDs, source provider, destination providers, and last-modified value. `workflow rm` also accepts `remove` and `delete`; it requires `-f, --force`. Both commands accept `--user-data <path>`. The parent group accepts `workflows` as an alias.

### Manage runs

| Command                   | Options and behavior                                                                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `run list`                | Lists newest-first. Filter by `--workflow`, `--project`, `--status`, or ISO `--since`. `--limit` defaults to 20.                                                                                                                                              |
| `run view <id>`           | Shows status, steps, outputs, and deliveries. Use `--step`, `--log`, `--log-failed`, or `--tail` to inspect logs. `--exit-status` returns nonzero for a finished unsuccessful run.                                                                            |
| `run watch <id>`          | Waits for completion. Supports `--compact`, `--interval`, `--timeout`, `--exit-status`, and `--events` for JSON Lines progress.                                                                                                                               |
| `run cancel <id>`         | Requests cancellation of a locally active run.                                                                                                                                                                                                                |
| `run artifacts <id>`      | Lists local, hosted, and missing artifacts.                                                                                                                                                                                                                   |
| `run download <id>`       | Copies or downloads artifacts to `--dir`. Use `--name` with artifact IDs or names to select outputs. Each copy gets its own directory.                                                                                                                        |
| `run rerun <id>`          | Starts a linked attempt using the recorded workflow fingerprint. `--failed` rebuilds dependencies for unsuccessful or unreached destinations. Use `--step <id>` to target one destination step. Supports `--dry-run`, `--detach`, and `--confirm-deliveries`. |
| `run delete <id> --force` | Deletes a finished run's data (steps, logs, output, artifacts and its managed files). The run stays in the history as a summary marked as data deleted.                                                                                                       |

Run lists, run details, and watch progress use labeled statuses and color when supported by the terminal. Set `NO_COLOR=1` for monochrome output. Watch emits terminal text by default, a final JSON result with `--json`, or live JSON Lines with `--events`. For an older run ID beginning with a hyphen, place it after `--`, as in `pipelab run view --json -- "$run_id"`.

These commands accept `--user-data` and `--json`. The latter also works with workflow list, inspect, check and run, legacy history and usage, and Cloud status. See [Automate workflow runs](/cli/automation) for examples.

### Pipelab Cloud sign-in

```text
pipelab settings cloud login
pipelab settings cloud status
pipelab settings cloud logout
```

`login` asks for the Pipelab account email and password in an interactive
terminal. Supabase stores the local session in the operating system credential
store. `status` shows the signed-in account without exposing its session token.
`logout` removes the session from this device only. Pass `--user-data <path>`
to use a separate local account context. CI uploads and token authentication
are deferred.

### Build history and maintenance

```text
pipelab history [project-id]
pipelab usage
pipelab purge [project-id]
```

- `history <project-id>` prints workflow run history for one project. `--limit <number>` defaults to `10`; `--user-data <path>` selects a different store. Use `--get <build-id>` to print one JSON history record, optionally scoped by project ID. Without either a project ID or `--get`, the command exits with an error. The current implementation's ordering should not be read as a guaranteed newest-first listing.
- `usage` reports workflow-history entry count, projects with history, history size, oldest/newest timestamps, user-data path, and cache path. It is not a general disk-usage report. It accepts `--user-data <path>`.
- `purge [project-id]` requires `-f, --force`. It removes workflow history and run-associated Pipelab-managed workspace, staging, and canonical cache folders for that project, or for all projects when no ID is supplied. Unrelated artifact and cache content is retained. It accepts `--user-data <path>`.

### Setup wizard

```text
pipelab setup
```

Accepts `--user-data <path>`. The interactive wizard writes the selected theme and locale. Authentication, PATH, shell completion, and telemetry setup are not implemented: if you select any of them, the wizard lists them as not applied and exits with status 1. Selecting none of them completes with status 0. Do not use this command as a substitute for cloud authentication setup.

## User-data defaults

Commands that accept `--user-data` otherwise use the platform-specific directory described in [CLI installation](/cli/installation). Development uses the `app-dev` suffix; a beta CLI build uses `app-beta`.
