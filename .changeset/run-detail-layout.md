---
"@pipelab/ui": patch
"@pipelab/shared": patch
---

The run detail screen is reorganized: a header with the status, start time, duration, step progress and the cancel button, a step list whose spinner no longer drifts, and a log that follows the running step until you pick another. Steps that read alike are told apart by architecture or numbered, and an empty log says whether the step has not started, is running, or produced no output.
