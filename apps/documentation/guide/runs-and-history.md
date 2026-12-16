# Review workflow runs and results

Release workflow history is available from the workflow's **Runs** tab. Open a
run to inspect its summary, task steps, logs, produced artifacts, and delivery
results. The project dashboard and each workflow's Runs tab read the same
Build History records; they do not keep separate run histories.

## Project dashboard

The dashboard summarizes the selected project from its run history:

- **Needs attention** lists workflows whose latest run failed or completed
  with errors (naming the failed destinations), and workflows that could
  not be loaded. Failed runs offer **Retry** and **View run**. When nothing
  needs attention it says so.
- **Statistics** cover the last 14 days by default: success rate and median build time,
  each compared with the previous 14 days, the number of runs per day, and
  delivered and failed destination uploads. A running run counts toward the run
  total but not toward the success rate.
- **Live now** lists, for each workflow and destination, the version from the
  latest completed delivery and when it happened. A destination whose newest
  delivery failed is flagged, since what is live is older than the last attempt.
- **Workflows** shows every workflow's latest run status, version and age, plus
  its last eight runs as colored marks, oldest first. A workflow that has never
  run offers **Run for the first time**.

Run history is stored in Pipelab's config folder as versioned JSON, like the rest of
Pipelab's data: `history/<project>.history.json` holds one summary per run (status,
version, timing, deliveries), which the dashboard reads its statistics from, and
`history/runs/<run>.json` holds what each run produced (steps, logs, output).
Deleting a run (by hand, with the CLI or through a retention policy) removes that
file, its artifacts and its managed folders, not the run: it stays in the Runs
list as a summary marked **Data deleted**, and keeps counting in the dashboard,
with nothing dropped with age. **Clear all run history** and `pipelab purge`
remove the history itself.

The **Statistics** period is yours to choose above the tiles: the last 14, 30,
90 or 365 days, or all time. Each period except all time is compared with the
period before it; all time has nothing to compare against. Long periods group
several days into each bar of the runs chart.

The workflow's **Artifacts** tab collects artifact records across its runs for
discovery. It links each artifact to the originating run; the run detail page
continues to show artifacts alongside the steps and delivery results that
produced them. Both lists name an artifact the same way (its platform and format), say which step made it, and offer the same **Open** and **Download** actions.

## Run list

The Runs page lists saved execution records for the selected workflow. It has
loading, empty, and error states. If a new run is still being persisted, the
detail page waits briefly and retries the lookup before showing an error.

## Run details

The run detail page shows:

- overall status and summary;
- each workflow step and its status, with a progress ring in place of the spinner and its percentage at the end of the title line for a running step that reports one, such as a Steam upload (hover it for what the step is doing), or a short note while it waits;
- provider phases nested under steps, including skipped, failed, and unreported work; a finished phase shows only its title, with its duration at the right end of the line, and its detail is a hover away, while a running, skipped or failed phase and any warning keep their text visible;
- step logs, which can be filtered by step;
- artifacts produced by build steps, each with the step that made it, its technology and its size (a single file also gets a SHA-256 checksum; a folder gets none);
- destination delivery results, grouped by destination (named as configured when the run started), each line naming the artifact delivered and the step that made it, with its time at the right.

The header gives the status, start time, duration, how many steps have finished
and the run ID (select it to copy it), with **Cancel run** on the right while the
run is active and **Run again** once it has finished. **Run again** opens the
workflow's release dialog with this run's version, so you can review it and
start a new run; the editor still validates the workflow first. **Logs**,
**Artifacts** and **Deliveries** are the sections below it. When steps failed, one **Failures** panel lists them, one line each; open a line for the explanation, the next action and the technical details, use **Fix** where Pipelab knows one, or the log button to jump to the step's output. **Hide** folds the whole panel away.

In **Logs**, the step list sits beside the execution log. While a run is active,
the log follows the step that is running, or the one that failed; select a step
to stay on it, or select **All logs** to see the full run. Steps that would
otherwise read alike are told apart by their target and architecture, or
numbered. Every step has an icon: the provider's, or one for the kind of step
(preflight, copy, archive, hook). The **Preflight checks** step lists each check
with its result and duration; its log repeats them, with the details each check
found. In a narrow window, the step list moves above the execution log.

When a run is still eligible for cancellation, the page can send a cancel
request. While a run is active, its detail page refreshes persisted history so
it remains current after a reload or when opened in another window. Live output
is kept while persisted updates arrive. Local artifact opening uses the desktop shell. Hosted artifacts can be
downloaded through the browser when the run contains a supported cloud artifact.

If a step fails, review its log and the provider's setup page before rerunning
the workflow. Failed run details summarize common authentication, permission,
connection, missing-file or tool, and disk-space failures when the error message
provides enough information. Forbidden responses point to checking destination
account permissions, while local `EACCES` or `EPERM` errors point to checking
permissions for the reported file path. Authentication failures point to
signing in again.
The summary identifies the failed step and
destination when available, shows how many steps succeeded and how many
artifacts were produced, and suggests a next action. Use **View step logs** to
jump to that step's output. Expand **Technical details** to inspect the provider's
original error and error code.

An artifact uploaded to Pipelab Cloud shows a **Copy link** button in the run
detail; see [Pipelab Cloud artifacts](./cloud-artifacts.md#share-and-delete).

Artifacts remain available from the **Artifacts** tab, including when a later
delivery step fails. After addressing the cause, use **Run again** or start a new workflow run. To
retry only the failed steps of a run, use the CLI's `pipelab run rerun <id> --failed`.

## History retention and cleanup

Pipelab retains run records and Pipelab-managed run artifacts by default; there
is no automatic age-based deletion. In Desktop, open **Settings →
Advanced → Clear all run history** to remove run history and each run's
Pipelab-managed workspace, staging, and cache folders for every project. The
operation is confirmed first and is blocked while a workflow is running. It
leaves unrelated files in artifact and cache storage untouched, along with
source and output files outside those run folders.

The CLI also supports `pipelab purge --force` to clear all history, or
`pipelab purge <project-id> --force` to clear one project's history and those
run-associated folders. See the [CLI reference](/cli/reference#build-history-and-maintenance)
for details.

To inspect a workflow plan without running provider tasks, use
[`pipelab workflow run <id-or-name> --dry-run`](/cli/reference#run-a-release-workflow).
