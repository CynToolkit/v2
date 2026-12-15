---
"@pipelab/core-node": minor
"@pipelab/shared": minor
"@pipelab/workflow-runtime": minor
"@pipelab/ui": minor
"@pipelab/cli": minor
---

Ship to some destinations only: `--destination <id>` (or `id:slot`) on `workflow run`, `workflow check` and `--dry-run`, and a **Ship to this destination only** button on each destination card. The planner builds only what the chosen destinations consume, ignores the other destinations' Connections and errors, refuses unknown, disabled or unreachable destinations, and a retry stays inside the original scope.

Create a share link automatically for every Pipelab Cloud upload and show it in the run detail, in the CLI output after a run, and in `run artifacts`.
