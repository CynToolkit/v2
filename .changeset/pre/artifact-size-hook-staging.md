---
"@pipelab/core-node": patch
"@pipelab/shared": patch
---

Every artifact of a run now records its size, and a single file its SHA-256, so the run page, the Artifacts tab and the retention preview show real sizes. A release hook's working copy is kept in the run's own staging folder instead of a temporary one, so the artifact it leaves stays where the run page says it is and is removed with the run.
