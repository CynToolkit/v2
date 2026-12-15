---
"@pipelab/ui": patch
"@pipelab/core-node": patch
---

The run page's Artifacts and Deliveries panels name things instead of showing ids: an artifact says which step made it and its technology, a delivery names the artifact it delivered and the step that made it with its time at the right, and a run records each destination's configured name so deliveries are grouped under it.

The run page's artifact list and the workflow's Artifacts tab now share one name for an artifact, the step that made it, and the same Open and Download actions.
