---
"@pipelab/shared": patch
"@pipelab/ui": patch
"@pipelab/cli": patch
"@pipelab/app": patch
---

`DO_NOT_TRACK=1` and `PIPELAB_TELEMETRY=0` now also turn off usage reports in the desktop editor, which previously ignored them. The CLI now asks on first launch in a terminal whether to allow reports (default: no), and documents the opt-in and opt-out in `pipelab --help` and in the README now shipped with the npm package.
