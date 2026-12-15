---
"@pipelab/shared": minor
"@pipelab/core-node": minor
"@pipelab/ui": minor
"@pipelab/cli": minor
"@pipelab/app": minor
---

Usage and crash reports are now opt-in. Desktop asks once, **Settings → General → Usage and crash reports** changes the answer, and nothing is stored or sent until it is allowed. Click capture and session replay are off, `DO_NOT_TRACK=1` and `PIPELAB_TELEMETRY=0` always turn reporting off, and the command line only reports when allowed (or with `PIPELAB_TELEMETRY=1`) and now sends its event before exiting. A build without a PostHog key no longer fails at startup.
