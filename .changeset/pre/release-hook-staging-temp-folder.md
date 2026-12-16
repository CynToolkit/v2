---
"@pipelab/core-node": patch
---

A beforeDeploy or afterBuild release hook no longer fails with `cannot copy … to a subdirectory of self` when its input is the run's own workspace (for example a decompressed Construct export). The hook now works on a copy staged in Pipelab's temporary folder.
