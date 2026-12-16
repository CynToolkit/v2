---
"@pipelab/shared": patch
"@pipelab/core-node": patch
"@pipelab/ui": patch
---

A Bundle build can now output a folder as well as a ZIP, and the folder keeps what all its inputs have in common (for example the platform), so a bundle of two macOS builds can be read by Steam. The Builds tab lets you choose the folder each Bundle input goes in, or the bundle root, for example the Intel build in `intel/` next to the Apple Silicon build, which gives Steam a single macOS depot with both. A Bundle with an input this host cannot build is skipped on that host instead of failing the plan, while the plan keeps drawing it, and the deployments that read it, faded, and the Builds tab marks it Unavailable instead of Not used.
