---
"@pipelab/workflow-runtime": patch
"@pipelab/core-node": patch
"@pipelab/shared": patch
"@pipelab/ui": patch
---

A Folder deployment now warns, while you edit it, when its subfolder already exists and holds files Pipelab did not create. The run still stops rather than erasing them; the warning says so before you run.
