---
"@pipelab/workflow-runtime": minor
"@pipelab/plugin-core": patch
"@pipelab/shared": patch
"@pipelab/core-node": patch
"@pipelab/providers": patch
"@pipelab/cli": patch
"@pipelab/ui": patch
---

A running step can report what it is doing and how far along it is. Steam, itch.io and Construct exports use it: the run page fills the step's status ring and shows only the percentage at the end of its title line (the message is a hover away), a Steam deployment waiting for its turn says so, SteamCMD's repeated upload passes are named, and only the first one fills the ring, so it never goes backwards, and logs keep one line per 10% instead of every redraw. itch.io's progress is now read correctly as a 0-1 fraction. The preflight reports through it too, naming the check and counting the checks done, so it no longer keeps its own 10% rule. A step has one progress, at the top level, and an empty report clears it. The CLI shows the same progress after the step's title. Tasks report it with `context.reportProgress({ message, percent })`, which emits a `step.progress` event.
