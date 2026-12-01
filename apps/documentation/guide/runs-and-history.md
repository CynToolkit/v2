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
- **Statistics** cover the last 14 days: success rate and median build time,
  each compared with the previous 14 days, the number of runs per day, and
  delivered and failed destination uploads. A running run counts toward the run
  total but not toward the success rate.
- **Live now** lists, for each workflow and destination, the version from the
  latest completed delivery and when it happened. A destination whose newest
  delivery failed is flagged, since what is live is older than the last attempt.
- **Workflows** shows every workflow's latest run status, version and age, plus
  its last eight runs as colored marks, oldest first. A workflow that has never
  run offers **Run for the first time**.

The workflow's **Artifacts** tab collects artifact records across its runs for
discovery. It links each artifact to the originating run; the run detail page
continues to show artifacts alongside the steps and delivery results that
produced them.

## Run list

The Runs page lists saved execution records for the selected workflow. It has
loading, empty, and error states. If a new run is still being persisted, the
detail page waits briefly and retries the lookup before showing an error.

## Run details

The run detail page shows:

- overall status and summary;
- each workflow step and its status;
- provider phases nested under steps, including skipped, failed, and unreported work;
- step logs, which can be filtered by step;
- artifacts produced by build steps;
- destination delivery results.

In a narrow window, the step list moves above the execution log. Select a step
to filter the log, or select **All logs** to see the full run.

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

Artifacts remain available from the **Artifacts** tab, including when a later
delivery step fails. Pipelab does not show a user-facing retry action in the run
detail screen; after addressing the cause, start a new workflow run.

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
