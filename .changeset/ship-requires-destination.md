---
"@pipelab/app": patch
"@pipelab/cli": patch
"@pipelab/ui": patch
---

A workflow without an enabled destination can no longer be shipped. It previously ran and reported success without delivering anything. The editor now shows a blocker that leads to Configuration, and `pipelab workflow run`, including with `--dry-run`, refuses the workflow with the same message.
