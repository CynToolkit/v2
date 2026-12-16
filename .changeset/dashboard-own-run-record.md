---
"@pipelab/shared": minor
"@pipelab/core-node": minor
"@pipelab/ui": minor
"@pipelab/cli": minor
---

Deleting a run, by hand, with `pipelab run delete` or through a retention policy, now deletes its data (steps, logs, output, artifacts and files) but keeps the run in the history as a summary marked "Data deleted", so the run list and the dashboard no longer shrink. Run history is stored as versioned JSON documents read through the shared migrators: a summary per project and one file per run for what it produced. The dashboard statistics period is no longer fixed to 14 days: choose 14, 30, 90 or 365 days, or all time. `pipelab run list` and `run view` report `dataDeleted`.
